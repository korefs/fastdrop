## Project Overview
FastDrop is a macOS menu bar application for quick file uploads. It supports multiple upload providers including 0x0.st (anonymous), Google Drive, and S3-compatible storage (generic S3 and Supabase).

## Technology Stack
- **Electron**: Main process, menu bar integration, file system operations
- **React 19** + **Vite**: Frontend UI
- **TypeScript**: Type safety across all code
- **TailwindCSS**: Styling framework
- **Lucide React**: Icon library (always use this, not other icon libraries)
- **Radix UI**: Component primitives (shadcn/ui style)

## Architecture

### Process Model
FastDrop follows the standard Electron multi-process architecture:

1. **Main Process** (`src/main.ts`):
   - Creates menu bar tray icon with drag-and-drop support
   - Manages frameless window positioning near tray
   - Handles file uploads to different providers (0x0.st, Google Drive, S3)
   - Manages app configuration stored in `~/.fastdrop/config.json`
   - Implements auto-updater using electron-updater with GitHub releases
   - Controls auto-start behavior via login items
   - Sends system notifications

2. **Preload Script** (`src/preload.ts`):
   - Exposes secure IPC bridge as `window.electronAPI`
   - All main-renderer communication goes through this API

3. **Renderer Process** (`src/App.tsx`):
   - React UI with drag-and-drop file interface
   - Manages file upload queue with states (idle, uploading, success, error)
   - Settings modal for provider configuration
   - Upload history persistence

### Upload Providers
The app supports 4 upload providers (defined in `src/interfaces/types.ts`):

- **0x0** (`uploadTo0x0`): Anonymous file hosting at 0x0.st
- **googledrive** (`uploadToGoogleDrive`): Requires OAuth client credentials, uploads to user's Drive
- **s3_generic** (`uploadToS3Generic`): Generic S3-compatible storage (AWS S3, Cloudflare R2, MinIO, etc.)
- **s3_supabase** (`uploadToS3Supabase`): Supabase Storage via S3 API

All provider configs are stored in `~/.fastdrop/config.json`.

### Key Features
- Drag files to menu bar icon or into app window
- Upload progress tracking with simulated progress bar
- Auto-copy URL to clipboard after upload (configurable)
- Upload history persisted locally
- Auto-start with system (login items)
- Auto-update from GitHub releases
- Desktop notifications on upload completion
- Delete confirmation dialogs

## Development Commands

### Setup
```bash
npm install
```

### Development
```bash
npm run dev
```
Starts Vite dev server (port 5173) and Electron in development mode with DevTools open.

### Building
```bash
npm run build
```
Builds both Vite renderer and compiles TypeScript for main/preload processes.

Individual build commands:
- `npm run build:vite` - Build React app
- `npm run build:electron` - Compile main process TypeScript
- `npm run build:preload` - Compile preload script (runs automatically on postinstall)

### Packaging
```bash
npm run package:mac
```
Generates app icons, builds all code, and packages as macOS DMG in `build/` directory.

Other packaging commands:
- `npm run package` - Multi-platform package
- `npm run generate-icons` - Generate icon files from source (required before packaging)

### Release
```bash
npm run release:mac
```
Same as package:mac but publishes to GitHub releases (requires GITHUB_TOKEN).

## File Structure

```
src/
├── main.ts              # Main Electron process
├── preload.ts           # IPC bridge (contextBridge)
├── App.tsx              # React UI (main component)
├── main.tsx             # React entry point
├── interfaces/types.ts  # TypeScript interfaces
├── lib/utils.ts         # Utility functions (cn, etc.)
└── components/ui/       # shadcn/ui components
    ├── button.tsx
    ├── progress.tsx
    └── dropdown-menu.tsx

scripts/
└── generate-icons.js    # Icon generation for electron-builder

assets/                  # Icon source files

build/                   # electron-builder output (gitignored)
dist/                    # Compiled output (gitignored)
```

## Configuration Files

- **config location**: `~/.fastdrop/config.json` (created at runtime)
- **tsconfig.json**: React renderer TypeScript config
- **tsconfig.electron.json**: Main process TypeScript config
- **tsconfig.preload.json**: Preload script TypeScript config
- **vite.config.js**: Vite dev server and build config
- **tailwind.config.js**: TailwindCSS configuration
- **package.json build field**: electron-builder settings

## Important Patterns

### IPC Communication
All main-renderer communication uses `window.electronAPI` from preload script:
```typescript
// Renderer → Main
const result = await window.electronAPI.uploadFile(filePath, provider)

// Main → Renderer
mainWindow?.webContents.send('files-dropped', files)
```

### State Management
Upload file state is managed in App.tsx with these states:
- `idle`: File added but not uploaded
- `uploading`: Upload in progress
- `success`: Upload completed with URL
- `error`: Upload failed with error message

### Config Persistence
All settings are saved to `~/.fastdrop/config.json` via IPC handlers in main.ts:
- `save-google-credentials` / `get-google-credentials`
- `save-s3-generic-config` / `get-s3-generic-config`
- `save-s3-supabase-config` / `get-s3-supabase-config`
- `set-selected-provider` / `get-selected-provider`
- `set-auto-start` / `get-auto-start`
- `set-auto-copy` / `get-auto-copy`
- `save-upload-history` / `get-upload-history`

### Window Management
- Window is frameless, transparent, with vibrancy effect
- Positioned dynamically near tray icon
- Auto-hides on blur
- Fixed size: 400x500px

## Styling Guidelines
- Use TailwindCSS utility classes
- Use Lucide React for all icons
- Follow shadcn/ui component patterns
- Use CSS variables for theming (defined in index.css)
- Custom scrollbar styling in index.css

## Commit Conventions
- Don't mention Claude in commit messages (per project instructions)
- Use conventional commits style where appropriate
