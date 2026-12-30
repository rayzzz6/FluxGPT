import base64, json, os, subprocess as sp, time, urllib.request as ur, urllib.error, wave

TOPIC, LANG, SECONDS = os.environ["TOPIC"], os.environ["LANGUAGE"], int(os.environ["SECONDS"])
GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/"
FLUX = "https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.2-klein-4b"
HERE = os.path.dirname(os.path.abspath(__file__))

def post(url, body, headers):
    for attempt in range(6):
        try:
            req = ur.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json", "Accept": "application/json", **headers})
            with ur.urlopen(req, timeout=300) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            detail = e.read().decode()[:500]
            if e.code not in (429, 500, 502, 503) or attempt == 5:
                raise SystemExit(f"Error {e.code} from {url}: {detail}")
            time.sleep(30 * (attempt + 1))

def gemini(model, body):
    d = post(f"{GEMINI}{model}:generateContent", body, {"x-goog-api-key": os.environ["GEMINI_API_KEY"]})
    return d["candidates"][0]["content"]["parts"][0]

def story():
    n = max(5, SECONDS // 12)
    words = int(SECONDS * (1.8 if LANG == "Malayalam" else 2.3))
    prompt = (f"Write an original blocky-game character video in {LANG} about: {TOPIC}. "
              f"Exactly {n} scenes, about {words} spoken words in total, strong opening line. "
              'Reply as JSON: {"characters": "English visual description of the characters", '
              f'"scenes": [{{"narration": "{LANG} text", "picture": "English image description"}}]}}')
    part = gemini("gemini-3.1-flash-lite", {"contents": [{"parts": [{"text": prompt}]}],
                                            "generationConfig": {"responseMimeType": "application/json"}})
    return json.loads(part["text"])

def picture(text, path):
    text = "Minecraft-style voxel game screenshot, cubic block characters, shader lighting, no text. " + text
    cf, token = os.environ.get("CF_ACCOUNT_ID"), os.environ.get("CF_API_TOKEN")
    if cf and token:
        d = post(f"https://api.cloudflare.com/client/v4/accounts/{cf}/ai/run/@cf/black-forest-labs/flux-1-schnell",
                 {"prompt": text, "steps": 4}, {"Authorization": f"Bearer {token}"})
        data = d["result"]["image"]
    else:
        d = post(FLUX, {"prompt": text, "width": 768, "height": 1344, "steps": 4, "seed": 7},
                 {"Authorization": f"Bearer {os.environ['NVIDIA_API_KEY']}"})
        art = d["artifacts"][0]
        if art.get("finishReason") == "CONTENT_FILTERED":
            raise SystemExit("NVIDIA filtered the picture. Add the Cloudflare secrets CF_ACCOUNT_ID and CF_API_TOKEN.")
        data = art["base64"]
    open(path, "wb").write(base64.b64decode(data))

def voice(text, path):
    part = gemini("gemini-3.8-flash-lite-tts", {"contents": [{"role": "user", "parts": [{"text": text, "speech_metadata": {"style": "casual Kerala accent, warm, cinematic storyteller"}}]}],
        "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": {"voiceConfig": {"voice": "Puck"}}}})
    open(path, "wb").write(base64.b64decode(part["inlineData"]["data"]))

def stamp(t):
    return f"0:{int(t // 60):02d}:{t % 60:05.2f}"

def captions(text, seconds, path):
    w = text.split()
    size = 3 if LANG == "Malayalam" else 5
    chunks = [" ".join(w[i:i + size]) for i in range(0, len(w), size)]
    total, t = sum(map(len, chunks)), 0
    lines = ["[Script Info]", "PlayResX: 1080", "PlayResY: 1920", "[V4+ Styles]",
             "Format: Name,Fontname,Fontsize,PrimaryColour,OutlineColour,Bold,Outline,Alignment,MarginL,MarginR,MarginV",
             f"Style: D,{'Noto Sans Malayalam' if LANG == 'Malayalam' else 'Noto Sans'},72,&H00FFFFFF,&H00000000,1,5,2,80,80,420",
             "[Events]", "Format: Start,End,Style,Text"]
    for c in chunks:
        end = t + seconds * len(c) / total
        lines.append(f"Dialogue: {stamp(t)},{stamp(end)},D,{c}")
        t = end
    open(path, "w", encoding="utf-8").write("\n".join(lines))

def own(name):
    for ext in ("mp4", "jpg", "png"):
        f = os.path.join(HERE, "media", f"{name}.{ext}")
        if os.path.exists(f):
            return f

def clip(i, source, seconds):
    frames = int(seconds * 30) + 1
    fit = "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,"
    if source.endswith(".mp4"):
        inp, vf = ["-stream_loop", "-1", "-i", source], fit + "fps=30,"
    else:
        inp = ["-loop", "1", "-framerate", "30", "-i", source]
        vf = fit + f"zoompan=z='1+0.12*on/{frames}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps=30,"
    vf += f"subtitles={i}.ass,fade=in:d=0.3,fade=out:st={seconds - 0.3:.2f}:d=0.3"
    sp.run(["ffmpeg", "-y", "-loglevel", "error", *inp, "-i", f"{i}.wav", "-map", "0:v", "-map", "1:a",
            "-vf", vf, "-af", "apad", "-t", f"{seconds:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "24",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", "-ac", "2", f"{i}.mp4"], check=True)

def endcard(i, lines):
    captions(" ", 6, f"{i}.ass")
    head = open(f"{i}.ass", encoding="utf-8").read().split("[Events]")[0]
    body = "\\N\\N".join(["{\\fs120}" + lines[0], "{\\fs52}" + lines[1], *lines[2:]])
    open(f"{i}.ass", "w").write(head + "[Events]\nFormat: Start,End,Style,Text\n"
        f"Dialogue: 0:00:00.00,0:00:06.00,D,{{\\an5\\fs60\\fad(900,0)}}{body}\n")
    with wave.open(f"{i}.wav", "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(24000); w.writeframes(bytes(48000 * 6))

def main():
    fixed = not TOPIC.strip()
    s = json.load(open(os.path.join(HERE, "script.json"), encoding="utf-8")) if fixed else story()
    json.dump(s, open("story.json", "w"), ensure_ascii=False, indent=1)
    scenes = s["scenes"]
    for i, scene in enumerate(scenes):
        print(f"Scene {i + 1}/{len(scenes)}", flush=True)
        source = own(f"scene{i + 1}")
        if not source:
            source = f"{i}.jpg"
            picture(f"{s['characters']}. {scene['picture']}", source)
        voice(scene["narration"], f"{i}.wav")
        with wave.open(f"{i}.wav") as a:
            spoken = a.getnframes() / a.getframerate()
        captions(scene["narration"], spoken, f"{i}.ass")
        clip(i, source, max(spoken + 0.6, 9 if fixed else 0))
    n = len(scenes)
    if fixed:
        source = own("end")
        if not source:
            source = f"{n}.jpg"
            picture(f"{s['characters']}. {s['end_picture']}", source)
        endcard(n, s["end_text"])
        clip(n, source, 6)
        n += 1
    open("list.txt", "w").write("".join(f"file '{i}.mp4'\n" for i in range(n)))
    sp.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-i", "list.txt", "-c", "copy", "reel.mp4"], check=True)
    music = os.path.join(HERE, "media", "music.mp3")
    if os.path.exists(music):
        os.rename("reel.mp4", "voice.mp4")
        sp.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "voice.mp4", "-stream_loop", "-1", "-i", music, "-filter_complex",
                "[1:a]volume=0.15[m];[0:a][m]amix=inputs=2:duration=first:normalize=0[a]",
                "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "reel.mp4"], check=True)
    print("Done: reel.mp4")

if __name__ == "__main__":
    main()
