; -- Messager Office Installer --

#define MyAppName "Messager Office"
#define MyAppVersion "1.1.0"
#define MyAppPublisher "Local Admin"
#define MyAppURL "http://localhost/messager"
#define MyAppExeName "Messager.exe"

[Setup]
; NOTE: The value of AppId uniquely identifies this application. Do not use the same AppId value in installers for other applications.
; (To generate a new GUID, click Tools | Generate GUID inside the IDE.)
AppId={{9ED9B320-9D7A-4B6A-9132-B83A20D12D10}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
;AppVerName={#MyAppName} {#MyAppVersion}
AppPublisher={#MyAppPublisher}
AppProvider={#MyAppPublisher}
AppPublisherURL={#MyAppURL}
AppSupportURL={#MyAppURL}
AppUpdatesURL={#MyAppURL}
DefaultDirName={autopf}\MessagerOffice
DisableProgramGroupPage=yes
; Uncomment the following line to run in non administrative install mode (install for current user only.)
;PrivilegesRequired=lowest
OutputDir=installer_output
OutputBaseFilename=Messager_Setup
Compression=lzma
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"
Name: "indonesian"; MessagesFile: "compiler:Languages\Indonesian.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"; Flags: unchecked

[Files]
; Salin semua file dari folder xampp/htdocs/messager
Source: "c:\xampp\htdocs\messager\*"; DestDir: "{app}"; Flags: igNoreversion recursesubdirs createallsubdirs
; Catatan: Ini akan menyalin kode sumber. Untuk aplikasi terkompilasi, 
; arahkan ke folder 'dist' hasil build electron.

[Icons]
Name: "{autoprograms}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"
Name: "{autodesktop}\{#MyAppName}"; Filename: "{app}\{#MyAppExeName}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "{cm:LaunchProgram,{#StringChange(MyAppName, '&', '&&')}}"; Flags: nowait postinstall skipifsilent

[Messages]
WelcomeLabel1=Selamat datang di penginstalan {#MyAppName}
WelcomeLabel2=Aplikasi Messenger Real-time untuk Kantor Anda.
FinishedLabel=Penginstalan selesai. {#MyAppName} siap dijalankan.
