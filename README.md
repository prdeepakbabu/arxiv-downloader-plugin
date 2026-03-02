# <img src="icons/icon48.png" alt="ArXiv PDF Downloader icon" width="32" valign="middle"> ArXiv PDF Downloader — Chrome Extension

A Chrome extension that scans your open browser tabs, batch-downloads PDFs from **ArXiv**, **HuggingFace Papers**, and **ar5iv**, names each file after the paper title, embeds rich metadata, and optionally classifies papers by AI topic — all without Python, Node.js, or any server.

## Features

- **Batch download** — one click downloads PDFs from every matching tab
- **Smart naming** — files are named after the paper title, not the ArXiv ID
- **Metadata embedding** — title, authors, abstract, categories, and topic tags written into each PDF via [pdf-lib](https://pdf-lib.js.org/)
- **AI topic tagging** — papers classified as NLP, CV, Speech, Agents, ML, Multimodal, or AI using ArXiv category codes and keyword matching
- **Topic subfolders** — optionally organizes downloads into `NLP/`, `CV/`, `ML/`, etc.
- **Multiple sources** — supports `arxiv.org`, `huggingface.co/papers/`, and `ar5iv.org`
- **Custom save folder** — choose any folder on your system via the File System Access API, or use a subfolder inside Downloads
- **Recently-closed tabs** — quickly reopen any tab that was closed after download
- **Configurable** — API delay, conflict handling, per-source toggles, and more

## Installation

### From source (all platforms)

1. **Clone or download** this repository:

   ```bash
   git clone https://github.com/prdeepakbabu/arxiv-pdf-downloader.git
   ```

2. Open **Google Chrome** and navigate to:

   ```
   chrome://extensions
   ```

3. Enable **Developer mode** (toggle in the top-right corner).

4. Click **Load unpacked**.

5. Select the cloned repository folder (the one containing `manifest.json`).

6. The extension now appears as **<img src="icons/icon16.png" alt="ArXiv PDF Downloader icon" width="16" valign="text-bottom"> ArXiv PDF Downloader** in your extensions list.

7. *(Optional)* Pin it to the toolbar — click the puzzle-piece icon in the Chrome toolbar, then click the pin icon next to ArXiv PDF Downloader.

### From Chrome Web Store

*Coming soon.*

## Usage

1. Open one or more paper tabs in Chrome:
   - `arxiv.org/abs/2301.12345`
   - `arxiv.org/pdf/2301.12345`
   - `huggingface.co/papers/2301.12345`
   - `ar5iv.org/abs/2301.12345`

2. Click the **<img src="icons/icon16.png" alt="ArXiv PDF Downloader icon" width="16" valign="text-bottom"> ArXiv PDF Downloader** icon in the toolbar.

3. Click **"Download All ArXiv Tabs"**.

4. Watch the progress log:

   ```
   Found 3 paper tab(s). Processing...
   [1/3] [NLP, ML] Attention Is All You Need → saved
   [2/3] [CV] DINOv2: Learning Robust Visual Features → saved
   [3/3] [Agents] ReAct: Synergizing Reasoning and Acting → saved
   Done! 3 saved.
   ```

5. PDFs are saved to `~/Downloads/arxiv-papers/` by default (configurable).

6. Matched tabs are closed automatically (configurable).

## Settings

Click the **gear icon** in the popup, or go to `chrome://extensions` → ArXiv PDF Downloader → **Details** → **Extension options**.

| Section | Setting | Default | Description |
|---------|---------|---------|-------------|
| Sources | arxiv.org | On | Detect `/abs/`, `/pdf/`, `/html/` pages |
| Sources | HuggingFace Papers | On | Detect `huggingface.co/papers/{id}` |
| Sources | ar5iv.org | On | Detect ar5iv HTML viewer pages |
| Download | Download folder | `arxiv-papers` | Subfolder inside Downloads, or use **Browse** to pick any folder |
| Download | If file exists | Auto-number | `Auto-number` / `Overwrite` / `Ask each time` |
| Download | Close tabs | On | Close tabs after successful download |
| Download | All windows | Off | Scan tabs across all Chrome windows |
| API | Delay between calls | 3 s | Rate-limit for ArXiv metadata API |
| PDF | Embed metadata | On | Write title, authors, abstract into PDF metadata fields |
| PDF | Tag by AI topic | On | Classify papers using categories + keyword matching |
| PDF | Topic subfolders | Off | Save into `NLP/`, `CV/`, `ML/`, etc. subfolders |

## Supported URL Formats

| Source | Example | Notes |
|--------|---------|-------|
| ArXiv abstract | `arxiv.org/abs/2301.12345` | Most common |
| ArXiv versioned | `arxiv.org/abs/2301.12345v2` | Version suffix ignored |
| ArXiv PDF | `arxiv.org/pdf/2301.12345.pdf` | |
| ArXiv HTML | `arxiv.org/html/2301.12345` | |
| Old-style ArXiv ID | `arxiv.org/abs/hep-th/0501184` | Subject-class IDs |
| HuggingFace | `huggingface.co/papers/2301.12345` | |
| ar5iv | `ar5iv.org/abs/2301.12345` | |
| ar5iv HTML | `ar5iv.org/html/2301.12345` | |

## Topic Tags

Papers are classified by matching ArXiv category codes and keywords in the title/abstract:

| Tag | Categories | Example Keywords |
|-----|-----------|-----------------|
| NLP | cs.CL, cs.IR | language model, llm, transformer, gpt, embedding |
| CV | cs.CV | image, vision, detection, segmentation, diffusion model |
| Speech | cs.SD, eess.AS | speech, audio, asr, text-to-speech, whisper |
| Agents | cs.MA, cs.RO | agent, reinforcement learning, multi-agent, planning |
| ML | cs.LG, stat.ML, cs.NE | machine learning, deep learning, fine-tuning |
| Multimodal | — | multimodal, vision-language, vlm, clip, vqa |
| AI | cs.AI | artificial intelligence, reasoning, knowledge graph |

A paper can match multiple tags. Tags appear in the download log and in the PDF Keywords metadata field.

## Project Structure

```
.
├── manifest.json        # Chrome extension manifest (Manifest V3)
├── popup.html           # Extension popup UI
├── popup.js             # Main download logic, metadata fetching, topic classification
├── options.html         # Settings page UI
├── options.js           # Settings page logic
├── folder-store.js      # IndexedDB helper for File System Access API directory handles
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── lib/
    └── pdf-lib.min.js   # pdf-lib library for PDF metadata embedding
```

## Troubleshooting

| Problem | Solution |
|---------|----------|
| "No ArXiv / HuggingFace / ar5iv tabs found" | Ensure at least one open tab has a supported URL and the source is enabled in Settings |
| PDF has generic name like `2301.12345.pdf` | ArXiv API call failed (rate limit or network). Increase API delay in Settings and retry |
| PDF not appearing in Downloads | Check `chrome://downloads` for blocked or paused items |
| Metadata not embedded | Ensure "Embed metadata in PDF" is on. pdf-lib may skip encrypted PDFs — the file is still saved without metadata |
| Tabs not closing | Ensure "Close tabs after download" is on. Chrome prevents closing the last remaining tab |
| Extension disappeared after Chrome update | Go to `chrome://extensions`, find the extension, and click Enable. If missing, repeat installation |

## License

This project is licensed under the [MIT License](LICENSE).

## Citation

If you use this project in your research or workflow, please cite it:

```bibtex
@software{piskala2025arxivdownloader,
  author    = {Piskala, Deepak Babu},
  title     = {ArXiv PDF Downloader},
  year      = {2026},
  url       = {https://github.com/prdeepakbabu/arxiv-pdf-downloader}
}
```

## Contributing

Contributions are welcome. Please open an issue first to discuss what you would like to change.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Commit your changes
4. Push to the branch (`git push origin feature/my-feature`)
5. Open a Pull Request
