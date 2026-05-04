# FastDrop

A macOS menu bar app for quick file uploads built with Tauri, React, and TypeScript.

## Demo

![Demo do projeto](fdrop/demo.gif)

## Features

- Lives in your macOS menu bar
- Tray window with drag-and-drop upload flow
- Upload to `0x0.st`
- Upload to Google Drive with OAuth connection
- Upload to generic S3-compatible storage
- Upload to Supabase Storage via S3 API
- Auto-start on login
- Native desktop notifications
- Same React/Tailwind frontend, now wrapped by Tauri

## Development

### Setup

1. Install dependencies:
```bash
npm install
```

2. Ensure the Rust toolchain is installed:
```bash
rustup show
```

### Running the app

```bash
npm run dev
```

This starts the Vite dev server and the Tauri shell.

### Building

```bash
npm run build
```

This runs a production Tauri build without bundling/signing.

### Packaging for macOS

```bash
npm run package:mac
```

## How to Use

1. Launch the app - it will appear in your menu bar
2. Click the menu bar icon
3. Drag files into the window or click to select them
4. Choose your upload service
5. For Google Drive, save your OAuth client credentials and click `Conectar Google Drive` once
6. Upload and copy the generated URL

## Architecture

- **Tauri backend** (`src-tauri/src/lib.rs`): tray, window lifecycle, config persistence, Google OAuth/upload
- **Renderer** (`src/App.tsx`): React UI
- **Desktop bridge** (`src/lib/desktop.ts`): Tauri JS API bindings plus S3 uploads in the frontend bridge
- **Styling**: TailwindCSS with shadcn/ui components

## Upload Services

### 0x0.st
- Anonymous file hosting
- No authentication required
- Files are automatically deleted after a period of inactivity

### Google Drive
- Requires a Google OAuth desktop/web client
- Save the Client ID and Client Secret in settings
- Use `Conectar Google Drive` to complete the OAuth flow in the browser
- Publicly shareable links are generated after upload

## License

MIT
