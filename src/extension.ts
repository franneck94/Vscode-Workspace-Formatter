import * as vscode from 'vscode';

import { collectFiles } from './utils/fileUtils';

const EXTENSION_NAME = 'Workspace_Formatter';
const DEFAULT_EXCLUDE_PATTERN = [
  '**/build',
  '**/node_modules',
  '**/.*',
  '**/.vscode',
];
const DEFAULT_INCLUDE_PATTERN = ['*'];

type Job = {
  file: string;
  organizeImports: boolean;
  save: boolean;
  close: boolean;
};

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(
    vscode.commands.registerCommand(
      `${EXTENSION_NAME}.runOnWorkspace`,
      async () => {
        const folders = vscode.workspace.workspaceFolders ?? [];
        await formatAll(folders.map((folder) => folder.uri));
      },
    ),
    vscode.commands.registerCommand(
      `${EXTENSION_NAME}.runOnContextMenu`,
      async (clicked?: vscode.Uri, selected?: vscode.Uri[]) => {
        const uris = selected?.length ? selected : clicked ? [clicked] : [];
        await formatAll(uris);
      },
    ),
  );
}

export function deactivate() {}

// Settings are resource scoped, so they are read per workspace folder
function getJobs(uri: vscode.Uri): Job[] {
  const folder = vscode.workspace.getWorkspaceFolder(uri);
  if (!folder) return [];

  const settings = vscode.workspace.getConfiguration(
    EXTENSION_NAME,
    folder.uri,
  );
  const filesExclude = vscode.workspace
    .getConfiguration('files', folder.uri)
    .get<Record<string, unknown>>('exclude', {});

  const organizeImports = settings.get('organizeImports', false);
  const save = settings.get('saveAfterFormat', true);
  const close = settings.get('closeAfterSave', true);

  return collectFiles(
    uri.fsPath,
    folder.uri.fsPath,
    settings.get('includePattern', DEFAULT_INCLUDE_PATTERN),
    [
      ...settings.get('excludePattern', DEFAULT_EXCLUDE_PATTERN),
      ...Object.keys(filesExclude).filter((key) => filesExclude[key] === true),
    ],
    settings.get('useGitignore', true),
  ).map((file) => ({ file, organizeImports, save, close }));
}

function getTabs() {
  return vscode.window.tabGroups.all.flatMap((group) => group.tabs);
}

function getTabUri(tab: vscode.Tab) {
  return tab.input instanceof vscode.TabInputText
    ? tab.input.uri.toString()
    : undefined;
}

async function formatAll(uris: vscode.Uri[]) {
  const jobs = new Map<string, Job>(); // overlapping selections count once
  for (const uri of uris) {
    try {
      for (const job of getJobs(uri)) jobs.set(job.file, job);
    } catch (error) {
      console.error(`Could not read ${uri.fsPath}`, error);
    }
  }

  if (jobs.size === 0) {
    vscode.window.showInformationMessage(
      'Workspace Formatter: No files to format. Check the include/exclude ' +
        'patterns and .gitignore.',
    );
    return;
  }

  const openTabs = new Set(getTabs().map(getTabUri).filter(Boolean) as string[]);

  await vscode.window.withProgress(
    {
      location: vscode.ProgressLocation.Notification,
      title: 'Formatting files',
      cancellable: true,
    },
    async (progress, cancellationToken) => {
      let done = 0;
      let failed = 0;

      for (const [i, job] of [...jobs.values()].entries()) {
        if (cancellationToken.isCancellationRequested) break;

        progress.report({
          message: `${i + 1}/${jobs.size}`,
          increment: 100 / jobs.size,
        });

        try {
          if (!(await formatFile(job, openTabs))) {
            // The user cancelled the save dialog, or saving is not possible
            vscode.window.showWarningMessage(
              `Workspace Formatter: Stopped, ${job.file} was not saved.`,
            );
            return;
          }
          done++;
        } catch (error) {
          failed++;
          console.error(`Could not format file ${job.file}`, error);
        }
      }

      // Not awaited, otherwise the progress notification stays open
      vscode.window.showInformationMessage(
        `Workspace Formatter: ${done} files processed, ${failed} failed.`,
      );
    },
  );
}

// Returns false if the file could not be saved
async function formatFile(job: Job, openTabs: Set<string>) {
  const document = await vscode.workspace.openTextDocument(job.file);
  await vscode.window.showTextDocument(document, {
    preserveFocus: false,
    preview: true,
  });
  if (job.organizeImports) {
    await vscode.commands.executeCommand('editor.action.organizeImports');
  }
  await vscode.commands.executeCommand('editor.action.formatDocument');

  if (job.save && document.isDirty && !(await document.save())) return false;

  // Keep tabs which were open before and files with unsaved changes
  const uri = document.uri.toString();
  if (job.close && !document.isDirty && !openTabs.has(uri)) {
    // Close this file's tab, the active editor may have changed meanwhile
    const tab = getTabs().find((tab) => getTabUri(tab) === uri);
    if (tab) await vscode.window.tabGroups.close(tab, true);
  }

  return true;
}
