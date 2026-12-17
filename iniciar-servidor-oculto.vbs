Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "C:\Users\Administrator\fotos_salve"
WshShell.Run "node server/index.js", 0, False
MsgBox "Servidor Fotos Salve iniciado em segundo plano (porta 8787).", 64, "Fotos Salve"