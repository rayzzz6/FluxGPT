import base64, json, os, subprocess as sp, time, urllib.request as ur, urllib.error, wave

TOPIC, LANG, SECONDS = os.environ["TOPIC"], os.environ["LANGUAGE"], int(os.environ["SECONDS"])
GEMINI = "https://generativelanguage.googleapis.com/v1beta/models/"
FLUX = "https://ai.api.nvidia.com/v1/genai/black-forest-labs/flux.1-schnell"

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
    d = post(FLUX, {"prompt": f"Voxel block-world video game art, cubic characters, no text. {text}",
                    "width": 768, "height": 1344, "steps": 4, "seed": 7},
             {"Authorization": f"Bearer {os.environ['NVIDIA_API_KEY']}"})
    data = d["artifacts"][0]["base64"] if "artifacts" in d else d["image"]
    open(path, "wb").write(base64.b64decode(data))

def voice(text, path):
    part = gemini("gemini-3.8-flash-lite-tts", {"contents": [{"role": "user", "parts": [{"text": text}]}],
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

def clip(i):
    with wave.open(f"{i}.wav") as a:
        seconds = a.getnframes() / a.getframerate()
    vf = ("scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,"
          f"zoompan=z='1+0.12*on/{int(seconds * 30) + 1}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1080x1920:fps=30,"
          f"subtitles={i}.ass")
    sp.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-framerate", "30", "-i", f"{i}.jpg", "-i", f"{i}.wav",
            "-vf", vf, "-t", f"{seconds:.3f}", "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-ar", "48000", f"{i}.mp4"], check=True)
    return seconds

def main():
    s = story()
    json.dump(s, open("story.json", "w"), ensure_ascii=False, indent=1)
    total = 0
    for i, scene in enumerate(s["scenes"]):
        print(f"Scene {i + 1}/{len(s['scenes'])}", flush=True)
        picture(f"{s['characters']}. {scene['picture']}", f"{i}.jpg")
        voice(scene["narration"], f"{i}.wav")
        with wave.open(f"{i}.wav") as a:
            captions(scene["narration"], a.getnframes() / a.getframerate(), f"{i}.ass")
        total += clip(i)
    open("list.txt", "w").write("".join(f"file '{i}.mp4'\n" for i in range(len(s["scenes"]))))
    sp.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-i", "list.txt", "-c", "copy", "reel.mp4"], check=True)
    print(f"Done: reel.mp4, {total:.0f} seconds")

if __name__ == "__main__":
    main()
