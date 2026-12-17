@echo off
echo Liberando porta 8787 (Fotos Salve) no Firewall do Windows...
netsh advfirewall firewall add rule name="Fotos Salve API 8787" dir=in action=allow protocol=TCP localport=8787 profile=private
echo.
echo Pronto. Se o celular ainda nao conectar, confirme que esta na mesma rede Wi-Fi.
pause