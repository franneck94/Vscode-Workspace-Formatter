# Pro Formatter Change Log

## Version 1.3.0: January 1, 2027

- **Bugfix**: .gitignore rules now work like in git (negations, nested and root anchored patterns)
- **Bugfix**: Exclude patterns containing "/" now apply to files
- **Bugfix**: node_modules is excluded by default
- **Bugfix**: "files.exclude" is respected
- **Bugfix**: "Run" works in multi root workspaces
- **Bugfix**: "Format Directory" no longer crashes without a selection
- **Bugfix**: Files with unsaved changes are no longer closed
- **Bugfix**: Closing closes the formatted file's tab, not the active editor
- **Bugfix**: A cancelled or failed save stops the whole run
- **Feature**: Option `useGitignore` (default: true)
- **Feature**: Option `organizeImports` (default: false)
- **Info**: A message shows how many files were processed and how many failed
- **Info**: Patterns without "/" match file and folder names, patterns with "/" match the path relative to the workspace folder

## Version 1.2.0: May 25, 2025

- **Bugfix**: Dont close pinned tabs
- **Bugfix**: Ignore gitingore files

## Version 1.1.0: Feb 14, 2024

- **Info**: Added node_modules to default exclude

## Version 1.0.0: Jul 11, 2023

- **Info**: Fixed bug where already opened files were closed

## Version 0.1.7: Nov 1, 2022

- **Info**: Added PayPal donation link

## Version 0.1.6: March 27, 2022

- **Bugfix**: Fixed bug for formatting a directory which had no sub directories

## Version 0.1.5: December 15, 2021

- **Bugfix**: Fixed bug for includePattern

## Version 0.1.4: December 14, 2021

- **Info**: Updated icon

## Version 0.1.3: December 14, 2021

- **Info**: Updated icon

## Version 0.1.2: December 14, 2021

- **Bugfix**: Fixed file path bug
- **Bugfix**: Fixed formatting bug
- **Info**: Removed *showFormatting* due to vscode API issues

## Version 0.1.1: December 14, 2021

- **Bugfix**: Fixed extension settings bug

## Version 0.1.0: December 14, 2021

- **Info**: First release, for more information see [README.md](./README.md)
