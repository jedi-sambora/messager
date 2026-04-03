' Messager Office Shortcut Creator
' Generate a desktop shortcut for the office messenger

Set WshShell = WScript.CreateObject("WScript.Shell")
strDesktop = WshShell.SpecialFolders("Desktop")
strPath = WshShell.CurrentDirectory

' Check for Electron binary if built, otherwise use default browser or Chrome App mode
strChrome = "C:\Program Files\Google\Chrome\Application\chrome.exe"
strChrome86 = "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
strBrowserPath = ""

If CreateObject("Scripting.FileSystemObject").FileExists(strChrome) Then
    strBrowserPath = strChrome
ElseIf CreateObject("Scripting.FileSystemObject").FileExists(strChrome86) Then
    strBrowserPath = strChrome86
End If

Set oShortcut = WshShell.CreateShortcut(strDesktop & "\Messager Office.lnk")
oShortcut.WindowStyle = 1
oShortcut.IconLocation = strPath & "\assets\img\icon.ico"

If strBrowserPath <> "" Then
    ' Open in "App Mode" for standalone window feel
    oShortcut.TargetPath = strBrowserPath
    oShortcut.Arguments = "--app=http://localhost/messager"
    oShortcut.Description = "Messager Office (Standalone Mode)"
Else
    ' Fallback to default browser if no Chrome
    oShortcut.TargetPath = "http://localhost/messager"
    oShortcut.Description = "Messager Office"
End If

oShortcut.Save

MsgBox "Installer Shortcut Berhasil! " & vbCrLf & "Ikon 'Messager Office' sekarang ada di Desktop.", 64, "Messager Installer"
