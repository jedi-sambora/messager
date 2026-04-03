const { app, BrowserWindow, Menu, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;
const configPath = path.join(app.getPath('userData'), 'config.json');

function loadConfig() {
    if (fs.existsSync(configPath)) {
        try {
            return JSON.parse(fs.readFileSync(configPath, 'utf8'));
        } catch (e) {
            return {};
        }
    }
    return {};
}

function saveConfig(config) {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
}

function createWindow() {
    const config = loadConfig();
    let serverUrl = config.serverUrl || 'http://localhost/messager';

    mainWindow = new BrowserWindow({
        width: 1100,
        height: 800,
        title: "Messager Office",
        icon: path.join(__dirname, 'assets/img/icon.ico'), // Ensure you have an icon
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true
        }
    });

    // Create Menu
    const template = [
        {
            label: 'File',
            submenu: [
                {
                    label: 'Set Server IP/URL',
                    click: async () => {
                        const { response } = await dialog.showMessageBox(mainWindow, {
                            type: 'question',
                            buttons: ['Cancel', 'OK'],
                            title: 'Server Settings',
                            message: 'Current Server: ' + serverUrl,
                            detail: 'To change server, click OK and follow instructions (simulated for now, usually needs a custom prompt).',
                        });
                        // In a real app, you'd show a modal form here.
                    }
                },
                { type: 'separator' },
                { role: 'quit' }
            ]
        },
        {
            label: 'View',
            submenu: [
                { role: 'reload' },
                { role: 'toggleDevTools' },
                { type: 'separator' },
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' }
            ]
        },
        {
            label: 'Help',
            submenu: [
                {
                    label: 'About Messager',
                    click: () => {
                        dialog.showMessageBox(mainWindow, {
                            title: "About",
                            message: "Messager Office v1.1.0",
                            detail: "A local real-time messenger for office teams."
                        });
                    }
                }
            ]
        }
    ];

    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);

    mainWindow.loadURL(serverUrl).catch(err => {
        console.error("Failed to load URL:", err);
        mainWindow.loadFile('assets/error.html'); // Fallback if server is down
    });

    mainWindow.on('closed', function () {
        mainWindow = null;
    });

    // Open links in external browser
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        shell.openExternal(url);
        return { action: 'deny' };
    });
}

app.on('ready', createWindow);

app.on('window-all-closed', function () {
    if (process.platform !== 'darwin') app.quit();
});

app.on('activate', function () {
    if (mainWindow === null) createWindow();
});
