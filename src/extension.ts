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

type Job = { file: string; save: boolean; close: boolean };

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
  ).map((file) => ({ file, save, close }));
}

function getOpenTabs() {
  const tabs = vscode.window.tabGroups.all.flatMap((group) => group.tabs);
  return new Set(
    tabs.map((tab) =>
      tab.input instanceof vscode.TabInputText ? tab.input.uri.toString() : '',
    ),
  );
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

  const openTabs = getOpenTabs();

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
          await formatFile(job, openTabs);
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

async function formatFile(job: Job, openTabs: Set<string>) {
  const document = await vscode.workspace.openTextDocument(job.file);
  await vscode.window.showTextDocument(document, {
    preserveFocus: false,
    preview: true,
  });
  await vscode.commands.executeCommand('editor.action.formatDocument');

  if (job.save && document.isDirty && !(await document.save())) {
    throw new Error('Saving failed');
  }

  // Keep tabs which were open before and files with unsaved changes
  if (
    job.close &&
    !document.isDirty &&
    !openTabs.has(document.uri.toString())
  ) {
    await vscode.commands.executeCommand('workbench.action.closeActiveEditor');
  }
}
