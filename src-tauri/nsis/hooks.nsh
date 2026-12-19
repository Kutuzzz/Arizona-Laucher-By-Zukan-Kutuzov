!define MUI_WELCOMEPAGE_TITLE_3LINES
!define MUI_FINISHPAGE_TITLE_3LINES
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP_STRETCH "AspectFitHeight"
!define MUI_HEADERIMAGE_UNBITMAP_STRETCH "AspectFitHeight"
!define MUI_UNICON "${TAURIDIR}\icons\icon.ico"

!macro NSIS_HOOK_PREFINISHPAGE
  ; Trailing backslash disables NSIS auto-appending "\Arizona Launcher by Kutuzov"
  ; when choosing a folder via Browse, dropping only the 2 files (.exe + uninstall.exe)
  ; directly into the chosen Arizona Launcher directory.
  InstallDir "${PLACEHOLDER_INSTALL_DIR}\"
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; Create an explicit Start Menu shortcut for the full uninstaller alongside the app shortcut
  CreateDirectory "$SMPROGRAMS\Arizona Launcher by Kutuzov"
  CreateShortcut "$SMPROGRAMS\Arizona Launcher by Kutuzov\Удалить Arizona Launcher by Kutuzov.lnk" "$INSTDIR\uninstall.exe" "" "$INSTDIR\uninstall.exe" 0
  ; Flush Windows Shell icon cache so taskbar & shortcuts immediately show the updated Vegas K icon
  System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Only perform full cleanup on real uninstallation (preserve user config & saved logins during Setup upgrades)
  ${If} $UpdateMode <> 1
    ; Remove Start Menu uninstall shortcut and folder if empty
    Delete "$SMPROGRAMS\Arizona Launcher by Kutuzov\Удалить Arizona Launcher by Kutuzov.lnk"
    RMDir "$SMPROGRAMS\Arizona Launcher by Kutuzov"

    ; Complete clean removal of launcher settings, cache, and WebView2 profile
    ; Note: User's GTA San Andreas / Arizona RP game directory is NEVER touched.
    RMDir /r "$APPDATA\Arizona Launcher by Kutuzov"
    RMDir /r "$APPDATA\dev.kutuzov.arizona.launcher"
    RMDir /r "$LOCALAPPDATA\dev.kutuzov.arizona.launcher"
    RMDir /r "$LOCALAPPDATA\Arizona Launcher by Kutuzov"
  ${EndIf}
  System::Call 'Shell32::SHChangeNotify(i 0x8000000, i 0, i 0, i 0)'
!macroend