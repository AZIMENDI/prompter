# Prompter: native iOS app plan (Mac-free)

## Stack
- Swift + SwiftUI, AVFoundation camera: iPhone 13 Pro front and back cameras record 4K at 30/60 fps.
- Recording: AVCaptureMovieFileOutput, saved to Photos via PHPhotoLibrary.
- Project generated from `project.yml` with XcodeGen, so no Xcode is needed on Windows.
- Layout = current PWA: dark text panel on top, rounded camera sheet below, resizable split, speed handle, font wheel, level, countdown, ring light, mirror.

## Build (cloud Mac)
- Codemagic: 500 free macOS M2 minutes a month on a personal account, which is about 30+ builds.
- Or GitHub Actions: free and unlimited on a public repo; on a private repo about 200 macOS minutes a month.

## Install on the iPhone
- A) Apple Developer Program ($99/yr): Codemagic uploads to TestFlight with an App Store Connect API key, and each build lasts 90 days.
- B) Free Apple ID: the CI builds an unsigned .ipa, then Sideloadly on Windows signs and installs it over USB. It expires after 7 days (re-sign without deleting it to keep the data), and at most 3 sideloaded apps.

## Phases
1. v1 native: camera 4K + teleprompter UI + recording to Photos + scripts.
2. Floating text over other apps (PiP: text rendered into sample buffers via AVPictureInPictureController).
3. Voice-follow: the Speech framework with the tr-TR recognizer + fuzzy match to Azerbaijani text (iOS has no az).

## Caveat
No simulator on Windows: each fix is tested on the phone after a cloud build (~10–15 min per cycle).
