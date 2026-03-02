'use strict';

// ---------------------------------------------------------------------------
// Topic classification map
// ---------------------------------------------------------------------------
const TOPIC_MAP = {
  NLP: {
    cats: ['cs.CL', 'cs.IR'],
    kw: ['language model', 'llm', 'transformer', 'bert', 'gpt', 'natural language',
         'machine translation', 'text generation', 'summarization', 'dialogue',
         'tokeniz', 'chatbot', 'embedding', 'question answer', 'sentiment']
  },
  CV: {
    cats: ['cs.CV'],
    kw: ['image', 'vision', 'visual', 'detection', 'segmentation', 'recognition',
         'resnet', 'vit', 'diffusion model', 'gan', 'generative adversarial',
         'convolutional', 'object detection', 'depth estimation', 'video']
  },
  Speech: {
    cats: ['cs.SD', 'eess.AS'],
    kw: ['speech', 'audio', 'asr', 'text-to-speech', 'speaker', 'acoustic',
         'phoneme', 'whisper', 'voice', 'speech separation', 'speech synthesis']
  },
  Agents: {
    cats: ['cs.MA', 'cs.RO'],
    kw: ['agent', 'reinforcement learning', 'multi-agent', 'tool use', 'autonomous',
         'decision making', 'planning', 'agentic', 'reward', 'environment']
  },
  ML: {
    cats: ['cs.LG', 'stat.ML', 'cs.NE'],
    kw: ['machine learning', 'deep learning', 'neural network', 'fine-tuning',
         'pretraining', 'few-shot', 'zero-shot', 'optimization', 'gradient']
  },
  Multimodal: {
    cats: [],
    kw: ['multimodal', 'vision-language', 'vlm', 'clip', 'image-text',
         'visual question', 'vqa', 'image captioning', 'grounding']
  },
  AI: {
    cats: ['cs.AI'],
    kw: ['artificial intelligence', 'reasoning', 'knowledge graph', 'symbolic']
  }
};

// ---------------------------------------------------------------------------
// isTargetTab — check if a tab matches any enabled source
// ---------------------------------------------------------------------------
function isTargetTab(tab, settings) {
  const url = tab.url || '';
  if (settings.sourceArxiv  && url.includes('arxiv.org'))              return true;
  if (settings.sourceHF     && url.includes('huggingface.co/papers/')) return true;
  if (settings.sourceAr5iv  && url.includes('ar5iv.org'))              return true;
  return false;
}

// ---------------------------------------------------------------------------
// extractPaperId — get ArXiv paper ID from various URL formats
// ---------------------------------------------------------------------------
function extractPaperId(url) {
  // arxiv.org: /abs/, /pdf/, /html/
  let m = url.match(/arxiv\.org\/(?:abs|pdf|html)\/([a-z\-]+\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?/i);
  if (m) return m[1];

  // HuggingFace Papers: huggingface.co/papers/2301.12345
  m = url.match(/huggingface\.co\/papers\/(\d{4}\.\d{4,5})/i);
  if (m) return m[1];

  // ar5iv: ar5iv.org/abs/2301.12345 or ar5iv.org/html/2301.12345
  m = url.match(/ar5iv\.org\/(?:abs|html)\/([a-z\-]+\/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?/i);
  if (m) return m[1];

  return null;
}

// ---------------------------------------------------------------------------
// fetchPaperMetadata — call ArXiv Atom API and parse the result
// ---------------------------------------------------------------------------
async function fetchPaperMetadata(paperId) {
  try {
    const url = `https://export.arxiv.org/api/query?id_list=${encodeURIComponent(paperId)}`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const text = await response.text();

    const parser = new DOMParser();
    // Strip default XML namespace so querySelector works reliably
    const cleanedText = text.replace(/ xmlns="[^"]*"/g, '');
    const xml = parser.parseFromString(cleanedText, 'application/xml');
    const entry = xml.querySelector('entry');
    if (!entry) throw new Error('No entry in API response');

    const title = (entry.querySelector('title')?.textContent || paperId).trim()
      .replace(/\s+/g, ' ');
    const abstract = (entry.querySelector('summary')?.textContent || '').trim()
      .replace(/\s+/g, ' ');
    const authors = [...entry.querySelectorAll('author name')]
      .map(a => a.textContent.trim());
    const published = (entry.querySelector('published')?.textContent || '').substring(0, 10);
    const categories = [...entry.querySelectorAll('category')]
      .map(c => c.getAttribute('term'))
      .filter(Boolean);

    return { title, authors, abstract, published, categories, arxivId: paperId };
  } catch (e) {
    console.warn('fetchPaperMetadata failed for', paperId, e);
    return { title: paperId, authors: [], abstract: '', published: '', categories: [], arxivId: paperId };
  }
}

// ---------------------------------------------------------------------------
// sanitizeFilename — make title safe for all OS file systems
// ---------------------------------------------------------------------------
function sanitizeFilename(title) {
  return title
    .replace(/[\\/:*?"<>|]/g, '')  // Windows-illegal chars (superset of Unix)
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202f\ufeff]/g, '') // control/invisible chars
    .replace(/\s+/g, '_')
    .substring(0, 200)
    .replace(/[_.]+$/, '')  // trailing dots/underscores (invalid on Windows)
    .replace(/^\.+/, '')    // leading dots (hidden files on Unix)
    || 'untitled';
}

// ---------------------------------------------------------------------------
// classifyPaper — assign AI topic tags using categories + keyword matching
// ---------------------------------------------------------------------------
function classifyPaper(metadata) {
  const text = `${metadata.title} ${metadata.abstract}`.toLowerCase();
  const tags = new Set();
  for (const [topic, { cats, kw }] of Object.entries(TOPIC_MAP)) {
    if (cats.some(c => metadata.categories.includes(c))) tags.add(topic);
    if (kw.some(k => text.includes(k)))                 tags.add(topic);
  }
  return [...tags];
}

// ---------------------------------------------------------------------------
// downloadPdf — download PDF, optionally embedding metadata via pdf-lib
// If a custom directory handle is provided, writes via File System Access API;
// otherwise falls back to chrome.downloads.download().
// ---------------------------------------------------------------------------
async function downloadPdf(paperId, metadata, filename, settings, dirHandle) {
  const pdfUrl = `https://arxiv.org/pdf/${paperId}.pdf`;

  // --- Path A: custom folder via File System Access API ---
  if (dirHandle) {
    const response = await fetch(pdfUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status} fetching PDF`);
    let pdfBytes = await response.arrayBuffer();

    // Embed metadata if enabled
    if (settings.embedMetadata && typeof PDFLib !== 'undefined') {
      try {
        const { PDFDocument } = PDFLib;
        const pdfDoc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });

        const tags = settings.tagPapers ? classifyPaper(metadata) : [];
        pdfDoc.setTitle(metadata.title);
        if (metadata.authors.length > 0) pdfDoc.setAuthor(metadata.authors.join(', '));
        if (metadata.abstract)           pdfDoc.setSubject(metadata.abstract.substring(0, 500));
        pdfDoc.setKeywords([metadata.arxivId, ...metadata.categories, ...tags]);
        pdfDoc.setProducer('ArXiv PDF Downloader');
        if (metadata.published)          pdfDoc.setCreationDate(new Date(metadata.published));

        pdfBytes = await pdfDoc.save();
      } catch (e) {
        console.warn('pdf-lib embedding failed, saving without metadata:', e);
      }
    }

    // Build path parts from the filename (e.g. "NLP/paper_name" → ['NLP','paper_name.pdf'])
    const pathParts = filename.split('/').filter(Boolean);
    // The filename passed in already omits ".pdf", so add it to the last segment
    pathParts[pathParts.length - 1] += '.pdf';

    await writeFSFile(dirHandle, pathParts, pdfBytes, settings.conflictAction);
    return;
  }

  // --- Path B: chrome.downloads (relative to ~/Downloads) ---
  if (settings.embedMetadata && typeof PDFLib !== 'undefined') {
    try {
      const response = await fetch(pdfUrl);
      if (!response.ok) throw new Error(`HTTP ${response.status} fetching PDF`);
      const arrayBuffer = await response.arrayBuffer();

      const { PDFDocument } = PDFLib;
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });

      const tags = settings.tagPapers ? classifyPaper(metadata) : [];
      pdfDoc.setTitle(metadata.title);
      if (metadata.authors.length > 0) pdfDoc.setAuthor(metadata.authors.join(', '));
      if (metadata.abstract)           pdfDoc.setSubject(metadata.abstract.substring(0, 500));
      pdfDoc.setKeywords([metadata.arxivId, ...metadata.categories, ...tags]);
      pdfDoc.setProducer('ArXiv PDF Downloader');
      if (metadata.published)          pdfDoc.setCreationDate(new Date(metadata.published));

      const modifiedBytes = await pdfDoc.save();
      const blob = new Blob([modifiedBytes], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);

      const downloadId = await chrome.downloads.download({
        url: blobUrl,
        filename: `${filename}.pdf`,
        conflictAction: settings.conflictAction
      });

      // Revoke blob URL once Chrome finishes (or fails) the download
      chrome.downloads.onChanged.addListener(function listener(delta) {
        if (delta.id === downloadId &&
            (delta.state?.current === 'complete' || delta.state?.current === 'interrupted')) {
          URL.revokeObjectURL(blobUrl);
          chrome.downloads.onChanged.removeListener(listener);
        }
      });
      return;
    } catch (e) {
      console.warn('pdf-lib embedding failed, falling back to direct URL:', e);
    }
  }

  // Fallback: direct URL download
  await chrome.downloads.download({
    url: pdfUrl,
    filename: `${filename}.pdf`,
    conflictAction: settings.conflictAction
  });
}

// ---------------------------------------------------------------------------
// Recently closed tabs — persisted across last 2 sessions via chrome.storage.local
// ---------------------------------------------------------------------------
async function getClosedTabs() {
  const data = await chrome.storage.local.get({ closedTabs: [] });
  return data.closedTabs;
}

async function bumpSession() {
  // Use chrome.storage.session as a "seen this Chrome session" flag.
  // session storage is ephemeral — cleared on Chrome restart.
  const { sessionBumped } = await chrome.storage.session.get({ sessionBumped: false });
  const data = await chrome.storage.local.get({ closedTabsSession: 0, closedTabs: [] });

  if (!sessionBumped) {
    // First popup open since Chrome started — new session
    const currentSession = data.closedTabsSession + 1;
    const pruned = data.closedTabs.filter(t => t.session >= currentSession - 1);
    await chrome.storage.local.set({ closedTabsSession: currentSession, closedTabs: pruned });
    await chrome.storage.session.set({ sessionBumped: true });
    return currentSession;
  }

  return data.closedTabsSession;
}

let _currentSession = 0;

async function saveClosedTab(tab, title, tags) {
  const closed = await getClosedTabs();
  closed.unshift({
    url: tab.url,
    title: title,
    tags: tags,
    session: _currentSession,
    closedAt: new Date().toISOString()
  });
  // Keep last 50 entries max
  if (closed.length > 50) closed.length = 50;
  await chrome.storage.local.set({ closedTabs: closed });
}

async function removeClosedTab(index) {
  const closed = await getClosedTabs();
  closed.splice(index, 1);
  await chrome.storage.local.set({ closedTabs: closed });
}

async function clearClosedTabs() {
  await chrome.storage.local.set({ closedTabs: [] });
}

async function renderClosedTabs() {
  const section = document.getElementById('closedSection');
  const list = document.getElementById('closedList');
  const closed = await getClosedTabs();

  list.innerHTML = '';
  if (closed.length === 0) {
    section.classList.remove('visible');
    return;
  }

  section.classList.add('visible');
  closed.forEach((item, idx) => {
    const entry = document.createElement('div');
    entry.className = 'closed-entry';

    const btn = document.createElement('button');
    btn.className = 'reopen-btn';
    btn.textContent = '\u21A9';
    btn.title = 'Reopen this tab';
    btn.addEventListener('click', async () => {
      await chrome.tabs.create({ url: item.url });
      await removeClosedTab(idx);
      renderClosedTabs();
    });

    const titleSpan = document.createElement('span');
    titleSpan.className = 'closed-title';
    const tagsPrefix = item.tags?.length ? `[${item.tags.join(', ')}] ` : '';
    titleSpan.textContent = tagsPrefix + item.title;
    titleSpan.title = item.url;

    entry.appendChild(btn);
    entry.appendChild(titleSpan);
    list.appendChild(entry);
  });
}

// ---------------------------------------------------------------------------
// processArxivTabs — main orchestration
// ---------------------------------------------------------------------------
async function processArxivTabs() {
  const btn = document.getElementById('downloadBtn');
  const logEl = document.getElementById('log');

  btn.disabled = true;
  logEl.innerHTML = '';
  logEl.classList.add('visible');

  function addLog(msg, type = 'info') {
    const div = document.createElement('div');
    div.className = `log-entry ${type}`;
    div.textContent = msg;
    logEl.appendChild(div);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  try {
    const settings = await chrome.storage.sync.get({
      // Sources
      sourceArxiv:    true,
      sourceHF:       true,
      sourceAr5iv:    true,
      // Downloads
      folder:         'arxiv-papers',
      useCustomFolder: false,
      customFolderName: '',
      conflictAction: 'uniquify',
      closeTabs:      true,
      allWindows:     false,
      // API
      apiDelay:       3,
      // PDF
      embedMetadata:  true,
      tagPapers:      true,
      topicFolders:   false
    });

    // Resolve custom folder handle (if configured).
    // getVerifiedHandle() may prompt for permission — the download button
    // click counts as the required user gesture.
    let dirHandle = null;
    if (settings.useCustomFolder) {
      dirHandle = await getVerifiedHandle();
      if (!dirHandle) {
        addLog('Custom folder permission denied — falling back to Downloads.', 'warning');
      }
    }

    const tabQuery = settings.allWindows ? {} : { currentWindow: true };
    const tabs = await chrome.tabs.query(tabQuery);
    const targetTabs = tabs.filter(tab => isTargetTab(tab, settings));

    if (targetTabs.length === 0) {
      addLog('No ArXiv / HuggingFace / ar5iv tabs found.', 'warning');
      btn.disabled = false;
      return;
    }

    addLog(`Found ${targetTabs.length} paper tab(s). Processing...`);

    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < targetTabs.length; i++) {
      const tab = targetTabs[i];
      const prefix = `[${i + 1}/${targetTabs.length}]`;

      try {
        const paperId = extractPaperId(tab.url);
        if (!paperId) {
          addLog(`${prefix} Skipped — could not extract paper ID from:\n${tab.url}`, 'warning');
          continue;
        }

        addLog(`${prefix} Fetching metadata for ${paperId}…`);
        const metadata = await fetchPaperMetadata(paperId);

        const tags = settings.tagPapers ? classifyPaper(metadata) : [];
        const tagsStr = tags.length > 0 ? `[${tags.join(', ')}] ` : '';

        let subfolder = '';
        if (settings.topicFolders) {
          subfolder = tags.length > 0 ? tags[0] : 'Other';
        }

        const safeName = sanitizeFilename(metadata.title);

        // When using a custom folder, skip the "folder" prefix — the user
        // already picked the exact destination. Only add topic subfolders.
        let filename;
        if (dirHandle) {
          filename = subfolder ? `${subfolder}/${safeName}` : safeName;
        } else {
          filename = subfolder
            ? `${settings.folder}/${subfolder}/${safeName}`
            : `${settings.folder}/${safeName}`;
        }

        await downloadPdf(paperId, metadata, filename, settings, dirHandle);
        addLog(`${prefix} ${tagsStr}${metadata.title} → saved`, 'success');
        successCount++;

        if (settings.closeTabs) {
          try {
            await saveClosedTab(tab, metadata.title, tags);
            await chrome.tabs.remove(tab.id);
          } catch (e) {
            addLog(`${prefix} Warning: could not close tab (${e.message})`, 'warning');
          }
        }
        // Rate-limit API calls (skip delay after last tab)
        if (i < targetTabs.length - 1) {
          await sleep(settings.apiDelay * 1000);
        }
      } catch (e) {
        addLog(`${prefix} Error: ${e.message}`, 'error');
        errorCount++;
      }
    }

    const summary = `Done! ${successCount} saved` + (errorCount > 0 ? `, ${errorCount} failed.` : '.');
    addLog(summary, successCount > 0 ? 'success' : 'warning');
  } catch (e) {
    addLog(`Fatal error: ${e.message}`, 'error');
  }

  btn.disabled = false;
  await renderClosedTabs();
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('downloadBtn').addEventListener('click', processArxivTabs);

  document.getElementById('openSettings').addEventListener('click', (e) => {
    e.preventDefault();
    chrome.runtime.openOptionsPage();
  });

  document.getElementById('reopenAllBtn').addEventListener('click', async () => {
    const closed = await getClosedTabs();
    for (const item of closed) {
      await chrome.tabs.create({ url: item.url });
    }
    await clearClosedTabs();
    renderClosedTabs();
  });

  // Bump session counter (prunes entries older than 2 sessions), then render
  bumpSession().then(s => { _currentSession = s; renderClosedTabs(); });
});
