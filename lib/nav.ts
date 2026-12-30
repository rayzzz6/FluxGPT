export const sections = ["AI Workspace","Video Studio","Image Studio","Audio Studio","Design Studio","Code Studio","Agents","Connections","Connector Builder","Workflows","Media Library","Activity Logs","Settings"] as const;
export const slug = (s: string) => s.toLowerCase().replace(/ /g, "-");
