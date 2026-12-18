# Vidlark

**A free recorder for videos. One red button records your camera, your mic and your screen, and gives you a finished video, ready to upload.**

[![MIT licence](https://img.shields.io/github/license/neel542/vidlark?color=3ecf8e&label=licence)](LICENSE) [![Mac: macOS 15 or later](https://img.shields.io/badge/Mac-macOS%2015%2B-1f2321)](#install-on-a-mac) [![Latest Windows beta](https://img.shields.io/github/v/release/neel542/vidlark?include_prereleases&filter=windows-v*&label=Windows%20beta&color=1f2321)](https://github.com/neel542/vidlark/releases)

**[Website](https://vidlark.neelmadhav.dev)** · **[Install on a Mac](#install-on-a-mac)** · **[Download for Windows](#install-on-windows-beta)** · **[How to use](docs/guide.md)** · **[Feedback](https://vidlark.neelmadhav.dev/feedback)**

<p align="center">
  <img src="docs/images/hero.png" alt="The Vidlark window during a take: the camera picture, the Sources list, the prompter, the timer and the stop button" width="900">
</p>

Vidlark is a free, open source alternative to Loom, made for filming YouTube videos. No account, no subscription, no watermark and no time limit. Everything stays on your computer.

## What you get

- **One button.** Camera and mic start together. Add your screen when you are ready.
- **A finished video.** When you stop, you get `video.mp4`, cut for you by your **Me** and **Screen** clicks.
- **Every source as its own file**, lined up by sound, ready for editing.
- **A transcript, YouTube chapters and a list of your retakes**, made on your own computer.
- **Phones as extra cameras and mics**, over Wi-Fi, with no app to install.
- **It never loses a take.** A crash keeps everything up to the last 2 seconds.

| The recording box | Pick what to share | Every take in one place |
|:---:|:---:|:---:|
| <img src="docs/images/box-screen.png" alt="The small recording box with Me, Screen, Mac sound, the time, the stop button and a face picture" width="200"> | <img src="docs/images/share-picker.png" alt="The What to share window, with Entire screen or A window, and a picture of each window" width="320"> | <img src="docs/images/recordings.png" alt="The Recordings page with a picture, name, length and size for every take" width="320"> |

## Install on a Mac

You need a Mac with Apple silicon (M1 or newer), macOS 15 or later, and an Apple ID (the free one you use for the App Store is fine).

There is no Mac download yet. You build Vidlark once, on your own Mac, for free. Pick one way:

- **[Let an AI set it up](#let-an-ai-set-it-up)**: paste one prompt into ChatGPT, Claude or any AI and follow along.
- **[Set it up yourself](#set-it-up-yourself)**: seven steps, about 30 minutes, most of it waiting for downloads.

### Let an AI set it up

Copy this prompt into **ChatGPT, Claude, Gemini or any AI chat**. If your AI can run commands on your Mac (Claude Code, Codex and similar), it does the work itself. If it cannot, it gives you one step at a time and waits for you.

```text
Help me install Vidlark on my Mac. Vidlark is a free, open source camera and screen
recorder: https://github.com/neel542/vidlark

How to help me:
- I am not a developer. Use plain words and tell me exactly what to click or paste.
- If you can run commands on my Mac yourself, do it. If you cannot, give me ONE step at a
  time and wait for me to say "done" or paste what I see before the next step.
- Before installing anything, tell me what it is for.
- Never ask for my passwords. When a step needs one, I type it myself.

The steps:
1. Check my Mac: Apple menu, About This Mac must show an Apple chip (M1 or newer) and
   macOS 15 or later. If not, stop and tell me Vidlark will not run on it.
2. Install Xcode from the App Store (free and large). Open it once, accept the licence,
   and skip extra platforms such as iOS.
3. In Terminal: xcode-select --install
4. Install Homebrew from https://brew.sh, run the "Next steps" lines it prints, then:
   brew install ffmpeg whisper-cpp
5. Get the free Apple Development certificate. Without it macOS refuses screen recording.
   In Xcode: Settings, Accounts, +, Apple ID, sign in. Select the account, Manage
   Certificates, +, Apple Development, Done. Check it in Terminal with:
   security find-identity -v -p codesigning
   One line must say "Apple Development".
6. Download and build Vidlark:
   cd ~ && git clone https://github.com/neel542/vidlark.git && cd vidlark && bash Tools/build.sh
   It should end with "Signed with: Apple Development" and "Built dist/Vidlark.app".
   If macOS asks whether codesign may use a key, I type my Mac password and click Always Allow.
7. For transcripts, download the speech model (about 550 MB):
   mkdir -p ~/.cache/whisper && curl -L -o ~/.cache/whisper/ggml-large-v3-turbo-q5_0.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin
8. Open it with: open ~/vidlark/dist/Vidlark.app
   Then allow the camera, the microphone and screen recording when macOS asks.

If a step fails, explain the error in one plain sentence and give me the fix.
The README at the link above has a "If something goes wrong" section.
```

Two steps are always yours, whichever AI you use: signing in with your Apple ID, and typing your Mac's password. An AI should never ask you for either.

### Set it up yourself

Open the **Terminal** app (in Applications, Utilities). Paste each command, press Return, and wait for it to finish.

1. **Install Xcode** from the App Store. Open it once and let it finish setting up. You do not need the extra platforms it offers, such as iOS.

2. **Install Xcode's command line tools.** If they are already there, Terminal says so.

   ```bash
   xcode-select --install
   ```

3. **Install Homebrew, then the two tools that finish each take.** ffmpeg makes the video and whisper-cpp writes the transcript. Homebrew may ask for your Mac's password; the letters do not show as you type. When it finishes, run the "Next steps" lines it prints.

   ```bash
   /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
   brew install ffmpeg whisper-cpp
   ```

4. **Get the free certificate.** Follow [the certificate steps](#the-free-certificate-step-by-step) below. This is the step most people miss.

5. **Download and build Vidlark.** It should end with `Signed with: Apple Development: ...` and `Built dist/Vidlark.app`.

   ```bash
   cd ~
   git clone https://github.com/neel542/vidlark.git
   cd vidlark
   bash Tools/build.sh
   ```

6. **For transcripts, download the speech model** (about 550 MB). Without it everything still records; only the transcript and the retakes list are skipped.

   ```bash
   mkdir -p ~/.cache/whisper
   curl -L -o ~/.cache/whisper/ggml-large-v3-turbo-q5_0.bin https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin
   ```

7. **Open Vidlark**, then go to [Record your first video](#record-your-first-video).

   ```bash
   open ~/vidlark/dist/Vidlark.app
   ```

To open it again later, double-click **Vidlark** in the `vidlark/dist` folder in your home folder.

### The free certificate, step by step

macOS only lets an app record the screen when it is signed with a real certificate. Without one, the camera and mic still record, but sharing the screen is refused. The certificate is free, needs no paid Apple Developer account, and stays on your Mac.

1. Open **Xcode**. In the menu bar, click **Xcode**, then **Settings**, then **Accounts**.
2. Click **+** at the bottom left, pick **Apple ID**, click **Continue**, and sign in.
3. Click your account, then **Manage Certificates**.
4. Click **+** at the bottom left, pick **Apple Development**, then click **Done**. You can quit Xcode now.
5. Check it worked. In Terminal, run the command below. One line should say `Apple Development`. If it says `0 valid identities found`, go back to step 3.

   ```bash
   security find-identity -v -p codesigning
   ```

6. Build again with `bash Tools/build.sh` from the `vidlark` folder. If macOS asks whether `codesign` may use a key, type your Mac's password and click **Always Allow**.

<details>
<summary><b>Updating to a newer version</b></summary>

Check Vidlark is not recording, because the build replaces the app. Your recordings and settings are kept.

```bash
cd ~/vidlark
git pull
bash Tools/build.sh
```
</details>

## Install on Windows (beta)

Vidlark for Windows records your camera, your mics and your screen and makes the finished video. It is new, so keep a copy of any take that matters. It needs Windows 11, 64-bit. Nothing else to install.

1. Download **[Vidlark-Windows.zip](https://github.com/neel542/vidlark/releases/download/windows-v0.2/Vidlark-Windows.zip)** (about 70 MB). Newer betas appear at the top of the [Releases page](https://github.com/neel542/vidlark/releases).
2. Right-click the zip, choose **Extract All**, then **Extract**. Keep the folder together.
3. Open the **Vidlark** folder and double-click **Vidlark.exe**.
4. If Windows says "Windows protected your PC", click **More info**, then **Run anyway**. It shows because Vidlark is new and not signed yet.

Takes are saved in `C:\Users\Public\Videos\Vidlark Recordings`. Not in this beta yet: the transcript, phones, live view, the prompter and the Recordings page. See the [release notes](windows/release-notes.md).

## Record your first video

These pictures are from the Mac. Windows works the same way, with fewer buttons.

**1. Allow the camera, the mic and the screen.** macOS asks for the camera and the mic the first time: click **Allow**. For the screen, click **Allow** under the Sources list, switch on **Vidlark** in System Settings (Privacy & Security, Screen & System Audio Recording), then quit Vidlark and open it again.

<img src="docs/images/permissions.png" alt="The Sources list with a note: Screen recording is not allowed yet, with an Allow button" width="380">

**2. Check the lamps are green.** The Sources list shows your camera, mic and screen. Say a few words and the mic's meter moves. Click a row to change it.

**3. Press the red button.** It counts 3, 2, 1. Start talking at the higher beep.

| Ready to record | The countdown |
|:---:|:---:|
| <img src="docs/images/ready.png" alt="The Vidlark window, ready: camera picture, Sources list with three green lamps, and the red record button" width="280"> | <img src="docs/images/countdown.png" alt="The Vidlark window counting down, showing a big 2" width="280"> |

**4. Share your screen when you want it in the video.** Press **Share screen**, pick **Entire screen** or **A window**, then **Share**.

<img src="docs/images/share-screen-button.png" alt="The Share screen button: Adds the screen to the video. This window then shrinks to a small box with Me, Screen and Stop." width="420">

**5. Use the small box.** **Me** shows your camera full screen, **Screen** shows the screen. The finished video follows these clicks. The box is never in the video.

| Showing the screen | Showing you (Me) |
|:---:|:---:|
| <img src="docs/images/box-screen.png" alt="The recording box on Screen, with a picture of your face under the controls" width="220"> | <img src="docs/images/box-me.png" alt="The recording box on Me: Back to the recorder, Me and Screen, Mac sound, the time and the stop button" width="260"> |

**6. Press stop.** Vidlark lines up the files and makes `video.mp4`. A long take takes a minute or two. Then click **Open folder**: `video.mp4` is the one to upload.

<img src="docs/images/finished.png" alt="Saved and finished. Transcript, chapters and retakes are in the folder. Open folder. Next video." width="420">

Made a mistake? Say **"retake"** and say the line again. `retakes.json` lists the time of every retake, so you can find them when editing.

[The full guide](docs/guide.md) covers scripts and the prompter, phones, extra mics, live view and every setting.

## Where your recordings go

Every take gets its own folder:

- **Mac:** `/Users/Shared/Vidlark Recordings/<date> <title>/recording-1/`
- **Windows:** `C:\Users\Public\Videos\Vidlark Recordings\<date> <title>\recording-1\`

| File | What it is |
|---|---|
| `video.mp4` | **The finished video, to upload.** |
| `camera.mov` | Your camera, with your voice. If you never shared the screen, this is your video. |
| `screen.mov` | Your screen, from the moment you shared it. |
| `camera-2.mov`, `mic-2.m4a` and on | Each extra camera, phone or mic. |
| `words.json` | The transcript, with the time of every word. |
| `chapters.txt` | YouTube chapters to paste into the description. |
| `retakes.json` | Every place you said "retake". |
| `report.md` | A plain summary of the take, including anything that went wrong. |

[PLAN.md](PLAN.md) explains every file.

## Phones as cameras

Any iPhone or Android phone can film or be a mic, over your Wi-Fi, with no app. Press **+ Add**, pick a phone option, and scan the QR code with the phone. The first time, the phone warns the connection is not private: that is expected, because the link is Vidlark's own on your Wi-Fi. Tap through it (**Show Details**, then **visit this website** on an iPhone; **Advanced**, then **Proceed** on Android). [More in the guide](docs/guide.md#cameras).

<img src="docs/images/phone-code.png" alt="The Connect a phone window: a QR code, three numbered steps and Connected, Wide 16:9, 1080p, 30 frames a second" width="560">

## If something goes wrong

<details>
<summary><b>Sharing the screen is refused, even though Vidlark is switched on in System Settings</b></summary>

Vidlark was built without the free certificate. Run `security find-identity -v -p codesigning` in Terminal. If no line says `Apple Development`, do [the certificate steps](#the-free-certificate-step-by-step) and build again. If the certificate is there and it is still refused, open System Settings, Privacy & Security, Screen & System Audio Recording, remove Vidlark with the **minus** button, then open Vidlark and allow it again.
</details>

<details>
<summary><b>There is no transcript, or chapters.txt is empty</b></summary>

Open `report.md` in the take's folder: it says why. Usually the speech model is missing (step 6 of the install) or whisper-cpp is not installed (`brew install whisper-cpp`). Chapters need at least three sections of 10 seconds or more, because YouTube needs three.
</details>

<details>
<summary><b>The camera does not show up</b></summary>

Open Settings, **Connect a camera**: it lists the cameras the Mac sees. Try another cable (some USB-C cables only charge), quit FaceTime or Zoom, and check System Settings, Privacy & Security, Camera has Vidlark switched on. If the picture says **Camera resting to save power**, click it.
</details>

<details>
<summary><b>The phone will not connect</b></summary>

The phone and the Mac must be on the same Wi-Fi. Keep the page open on the phone during the take. To scan again, open the phone's row menu and pick **Show the code again**.
</details>

<details>
<summary><b>The camera froze once the screen was shared, or the take stopped by itself</b></summary>

Low Power Mode is probably on: plug in the charger or turn it off in System Settings, Battery. If the camera stops sending pictures, Vidlark stops the take and says so. Everything recorded until then is kept.
</details>

<details>
<summary><b>Windows: no camera picture or mic meter</b></summary>

Open Windows Settings, Privacy & security, Camera, and switch on **Let desktop apps access your camera**. Do the same under Microphone.
</details>

Still stuck? [Send feedback](https://vidlark.neelmadhav.dev/feedback) (no GitHub account needed) or [open an issue](https://github.com/neel542/vidlark/issues/new/choose).

## Change it with AI

Vidlark is open source, so you can change it in plain words with an AI coding tool such as [Claude Code](https://claude.com/claude-code) or Codex. You do not need to code.

1. Open the `vidlark` folder in the AI tool.
2. Say what you want, for example "Make the countdown 5 seconds" or "Save my takes in my Movies folder".
3. The AI makes the change, builds Vidlark and runs the tests. [CLAUDE.md](CLAUDE.md) tells it how the project fits together.

Want to share your change? [CONTRIBUTING.md](CONTRIBUTING.md) explains how to send a pull request.

## Privacy

Your video, sound and transcript stay on your computer. Vidlark has no account and sends nothing anywhere. Phones connect straight to your Mac over your own Wi-Fi. The one exception is live view's **Anywhere** mode, which you have to switch on: it sends the live page through a free Cloudflare tunnel to whoever has the secret link.

## Licence

MIT. Use it, change it and share it for free, as long as the notice in [LICENSE](LICENSE) stays with it.
