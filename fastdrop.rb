cask "fastdrop" do
  version "1.5.2"
  sha256 "3deb07ac487ed6e95925f3f1150d7cd02fc2213fac15c004bc890ba8dac4d8be"

  url "https://github.com/korefs/fastdrop/releases/download/v#{version}/FastDrop-#{version}-arm64.dmg"
  name "FastDrop"
  desc "Fast file upload utility for macOS menu bar"
  homepage "https://github.com/korefs/fastdrop"

  livecheck do
    url :url
    strategy :github_latest
  end

  app "FastDrop.app"

  zap trash: [
    "~/Library/Application Support/FastDrop",
    "~/Library/Caches/com.fastdrop.app",
    "~/Library/Caches/com.fastdrop.app.ShipIt",
    "~/Library/Preferences/com.fastdrop.app.plist",
    "~/Library/Saved Application State/com.fastdrop.app.savedState",
    "~/.fastdrop",
  ]
end
