'use strict';

const DEFAULT_SETTINGS = {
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
};

const CHECKBOX_IDS = [
  'sourceArxiv', 'sourceHF', 'sourceAr5iv',
  'closeTabs', 'allWindows',
  'embedMetadata', 'tagPapers', 'topicFolders'
];

// ---------------------------------------------------------------------------
// Folder-picker UI helpers
// ---------------------------------------------------------------------------
function showDefaultFolderUI() {
  document.getElementById('defaultFolderRow').style.display = '';
  document.getElementById('folderHintDefault').style.display = '';
  document.getElementById('customFolderRow').style.display = 'none';
}

function showCustomFolderUI(name) {
  document.getElementById('defaultFolderRow').style.display = 'none';
  document.getElementById('folderHintDefault').style.display = 'none';
  document.getElementById('customFolderRow').style.display = '';
  document.getElementById('customFolderName').textContent = name || '(unknown)';
}

async function pickFolder() {
  try {
    const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
    await saveDirectoryHandle(handle);
    await chrome.storage.sync.set({ useCustomFolder: true, customFolderName: handle.name });
    showCustomFolderUI(handle.name);
  } catch (e) {
    // User cancelled the picker — do nothing
    if (e.name !== 'AbortError') console.warn('Folder picker error:', e);
  }
}

async function resetFolder() {
  await clearDirectoryHandle();
  await chrome.storage.sync.set({ useCustomFolder: false, customFolderName: '' });
  showDefaultFolderUI();
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', async () => {
  // Load saved settings (fall back to defaults for any missing keys)
  const settings = await chrome.storage.sync.get(DEFAULT_SETTINGS);

  // Populate checkboxes
  for (const id of CHECKBOX_IDS) {
    const el = document.getElementById(id);
    if (el) el.checked = !!settings[id];
  }

  // Populate text / number inputs
  document.getElementById('folder').value   = settings.folder;
  document.getElementById('apiDelay').value = settings.apiDelay;

  // Populate select
  document.getElementById('conflictAction').value = settings.conflictAction;

  // Folder-picker: show correct UI based on saved state
  if (settings.useCustomFolder && settings.customFolderName) {
    showCustomFolderUI(settings.customFolderName);
  } else {
    showDefaultFolderUI();
  }

  // Wire up folder picker buttons
  document.getElementById('chooseFolderBtn').addEventListener('click', pickFolder);
  document.getElementById('changeFolderBtn').addEventListener('click', pickFolder);
  document.getElementById('resetFolderBtn').addEventListener('click', (e) => {
    e.preventDefault();
    resetFolder();
  });

  // Save button
  document.getElementById('saveBtn').addEventListener('click', async () => {
    const currentCustom = await chrome.storage.sync.get({ useCustomFolder: false, customFolderName: '' });

    const newSettings = {
      // Sources
      sourceArxiv:    document.getElementById('sourceArxiv').checked,
      sourceHF:       document.getElementById('sourceHF').checked,
      sourceAr5iv:    document.getElementById('sourceAr5iv').checked,
      // Downloads
      folder:         document.getElementById('folder').value.trim() || 'arxiv-papers',
      useCustomFolder: currentCustom.useCustomFolder,
      customFolderName: currentCustom.customFolderName,
      conflictAction: document.getElementById('conflictAction').value,
      closeTabs:      document.getElementById('closeTabs').checked,
      allWindows:     document.getElementById('allWindows').checked,
      // API
      apiDelay:       Math.max(1, Math.min(10, parseInt(document.getElementById('apiDelay').value, 10) || 3)),
      // PDF
      embedMetadata:  document.getElementById('embedMetadata').checked,
      tagPapers:      document.getElementById('tagPapers').checked,
      topicFolders:   document.getElementById('topicFolders').checked
    };

    await chrome.storage.sync.set(newSettings);

    const msg = document.getElementById('savedMsg');
    msg.textContent = 'Saved!';
    setTimeout(() => { msg.textContent = ''; }, 2000);
  });
});
