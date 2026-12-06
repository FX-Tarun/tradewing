const { app, BrowserWindow, dialog, session } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");
const net = require("node:net");
const http = require("node:http");

let mainWindow;
let serverProcess;

const APP_ID = "com.tradewing.desktop";

// Configure writable Electron data and cache directories.
const userDataPath = path.join(app.getPath("appData"), "TradeWing");
const cachePath = path.join(userDataPath, "Cache");

fs.mkdirSync(cachePath, { recursive: true });

app.setPath("userData", userDataPath);
app.setPath("cache", cachePath);
app.commandLine.appendSwitch("disk-cache-dir", cachePath);

const gotLock = app.requestSingleInstanceLock();

if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  function getAvailablePort() {
    return new Promise((resolve, reject) => {
      const server = net.createServer();

      server.once("error", reject);

      server.listen(0, "127.0.0.1", () => {
        const port = server.address().port;

        server.close((error) => {
          if (error) reject(error);
          else resolve(port);
        });
      });
    });
  }

  function waitForServer(port, timeout = 60000) {
    return new Promise((resolve, reject) => {
      const startedAt = Date.now();

      function check() {
        const request = http.get(
          `http://127.0.0.1:${port}/`,
          (response) => {
            response.resume();

            if (response.statusCode >= 400) {
              reject(
                new Error(`Server returned HTTP ${response.statusCode}`)
              );
              return;
            }

            resolve();
          }
        );

        request.on("error", () => {
          if (Date.now() - startedAt > timeout) {
            reject(new Error("TradeWing server failed to start."));
          } else {
            setTimeout(check, 500);
          }
        });
      }

      check();
    });
  }

  async function startProductionServer() {
    const serverPath = path.join(
      process.resourcesPath,
      "tradewing-server",
      "server.js"
    );

    const port = await getAvailablePort();

    serverProcess = spawn(process.execPath, [serverPath], {
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: "1",
        NODE_ENV: "production",
        PORT: String(port),
        HOSTNAME: "127.0.0.1",
      },
      windowsHide: true,
      stdio: "inherit",
    });

    await waitForServer(port);

    return `http://127.0.0.1:${port}`;
  }

  function createWindow(url) {
    mainWindow = new BrowserWindow({
      width: 1440,
      height: 900,
      minWidth: 1100,
      minHeight: 700,
      show: true,
      autoHideMenuBar: true,
      backgroundColor: "#050A11",
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
      },
    });

    mainWindow.webContents.on(
      "did-fail-load",
      (event, errorCode, errorDescription, validatedURL) => {
        console.error("TradeWing loading failed:", {
          errorCode,
          errorDescription,
          validatedURL,
        });
      }
    );

    mainWindow.webContents.on("render-process-gone", (event, details) => {
      console.error("TradeWing renderer stopped:", details);
    });

    mainWindow.loadURL(url).catch((error) => {
      dialog.showErrorBox("TradeWing Loading Error", error.message);
    });

    // Temporarily open Developer Tools to diagnose loading problems.
    mainWindow.webContents.openDevTools({ mode: "detach" });

    mainWindow.on("closed", () => {
      mainWindow = null;
    });
  }

  app.whenReady().then(async () => {
  app.setAppUserModelId(APP_ID);

  // Allow microphone and audio input permissions.
  session.defaultSession.setPermissionRequestHandler(
    (webContents, permission, callback) => {
      const allowedPermissions = [
        "media",
        "audioCapture",
      ];

      callback(allowedPermissions.includes(permission));
    }
  );

  session.defaultSession.setPermissionCheckHandler(
    (webContents, permission) => {
      return [
        "media",
        "audioCapture",
      ].includes(permission);
    }
  );

  try {
    const url = app.isPackaged
      ? await startProductionServer()
      : "http://localhost:3000";

    console.log("Loading TradeWing from:", url);

    createWindow(url);
  } catch (error) {
    console.error("TradeWing startup failed:", error);

    dialog.showErrorBox(
      "TradeWing Startup Error",
      error.message
    );

    app.quit();
  }
});

  app.on("before-quit", () => {
    if (serverProcess && !serverProcess.killed) {
      serverProcess.kill();
    }
  });

  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
      app.quit();
    }
  });
}
