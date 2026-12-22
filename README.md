# Iris Lab — public static mirror

Vietnamese Iris SVM FPGA learning site with an interactive DE2i-150 board,
guided ROM/BIST/UART exercises and locally hosted videos.

This repository contains the published static files. It runs independently of
ChatGPT Sites: HTML, JavaScript, board geometry, coefficients, video and captions
are served here. Reference links to the original project remain attributed.

Publishing branch: `codex/github-pages`, directory `/`.
`deployment.json` records the source commit and SHA-256 of every website asset.

The mirror is refreshed by `publish_iris_mirror.py` in the author's workspace
after changing the source website. A source update alone does not refresh this
mirror. Learner progress and notes are stored locally in each browser/origin.
