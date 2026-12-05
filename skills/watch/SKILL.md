---
name: watch
description: "Answers from a video's speech transcript, citing the moment of each fact. Use when the user gives a video url or YouTube id to summarise, question or mine. Not for web pages."
argument-hint: "video, profile, channel or playlist url [more urls] [question]"
model: sonnet
effort: medium
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs")
---

# Watch

**Answer from the transcript, and cite the moment.** The user checks a claim by jumping to that second, so stamp each fact.

## Get the transcript

Quote every url, because zsh reads `?` as a glob. Make `<scratch>/watch/<id>/` as the folder of each video.

1. **A profile, channel or playlist:** `yt-dlp --flat-playlist --playlist-end 20 --print '%(webpage_url)s\t%(title)s\t%(upload_date)s\t%(duration_string)s\t%(view_count)s' '<url>'`, then pick the videos the question needs, by date when the user wants recent ones.
2. **Each video:** take the videos one at a time. Skip a video whose folder already holds `audio.vtt`. Fetch the audio with `yt-dlp -x --audio-format wav -o '<folder>/audio.%(ext)s' '<url>'`, unless its folder already holds `audio.wav`. Then transcribe it with `PYTHONUTF8=1 "$(uv tool dir --bin)/whisper-ctranslate2" '<folder>/audio.wav' --model large-v3-turbo --output_format vtt --output_dir '<folder>' --vad_filter True`.

Use a model the user names instead. On an Apple Silicon Mac (`uname -sm` prints `Darwin arm64`), add `--device mps`, because the default runs on the CPU, 3.4 times slower. When `whisper-ctranslate2` is missing, ask before `uv tool install whisper-ctranslate2`; on a no, stop. YouTube's terms of use limit downloading without permission.

## Answer

Read each vtt file in parts of about 300 lines. Cite as `[mm:ss](<url>&t=<seconds>)` on YouTube and Vimeo, else `[mm:ss]` with the video id.

```markdown
Good: The cache is cleared on every deploy [12:04](https://www.youtube.com/watch?v=abc123&t=724).
Bad: The talk covers caching and deploys.
```

Say what the transcript cannot hold: it mishears names and numbers, misses slides, code and diagrams, and marks no speakers.

## When stuck

| Situation | Do |
|---|---|
| HTTP 429 | Fetch nothing more, answer from what you have and name the videos left open. |
| The question needs what is on screen | Say the transcript cannot show it. |
| yt-dlp warns `n challenge solving failed`, yet the audio downloads | Go on, because the audio is complete; tell the user to update yt-dlp. |

!`node "${CLAUDE_PLUGIN_ROOT}/scripts/rules.mjs"`
