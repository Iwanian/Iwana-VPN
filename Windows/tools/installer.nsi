; Iwana VPN Windows installer - built with makensis (tools/build.js)
; Universal installer. Parameters: -DARCH=ia32  -DSRC=app folder  -DOUT=output file  -DVERSION=...
Unicode true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
!include "MUI2.nsh"
!include "x64.nsh"
!include "WinVer.nsh"

!define APP "IwanaVPN"
!define TITLE "Iwana VPN"
!define UNINST "Software\Microsoft\Windows\CurrentVersion\Uninstall\${APP}"

Name "${TITLE}"
OutFile "${OUT}"
RequestExecutionLevel admin
ManifestSupportedOS all
ManifestDPIAware true
BrandingText "${TITLE} ${VERSION} (universal: x86 / x64 / ARM64)"
!if "${ARCH}" == "ia32"
  InstallDir "$PROGRAMFILES32\${APP}"
!else
  InstallDir "$PROGRAMFILES64\${APP}"
!endif
InstallDirRegKey HKLM "Software\${APP}" "InstallDir"

!define MUI_ICON "..\assets\icon.ico"
!define MUI_UNICON "..\assets\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP}.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Launch ${TITLE}"

!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ; Universal installer (Electron 22): Windows 7, 8, 8.1, 10 and 11
  ${IfNot} ${AtLeastWin7}
    MessageBox MB_ICONSTOP "${TITLE} requires Windows 7 or newer."
    Abort
  ${EndIf}
!if "${ARCH}" != "ia32"
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "This installer is for 64-bit Windows. Please use the 32-bit installer."
    Abort
  ${EndIf}
!endif
FunctionEnd

Section "Install"
  SetShellVarContext all
  nsExec::Exec 'taskkill /F /IM ${APP}.exe'
  nsExec::Exec 'taskkill /F /IM xray.exe'
  Sleep 400
  SetOutPath "$INSTDIR"
  File /r "${SRC}\*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ; Shortcuts: the app manifest requests administrator rights, so shortcuts start it elevated
  CreateDirectory "$SMPROGRAMS\${TITLE}"
  CreateShortCut "$SMPROGRAMS\${TITLE}\${TITLE}.lnk" "$INSTDIR\${APP}.exe" "" "$INSTDIR\${APP}.exe" 0
  CreateShortCut "$SMPROGRAMS\${TITLE}\Uninstall ${TITLE}.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\${TITLE}.lnk" "$INSTDIR\${APP}.exe" "" "$INSTDIR\${APP}.exe" 0
  WriteRegStr HKLM "Software\${APP}" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "${UNINST}" "DisplayName" "${TITLE}"
  WriteRegStr HKLM "${UNINST}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINST}" "DisplayIcon" "$INSTDIR\${APP}.exe"
  WriteRegStr HKLM "${UNINST}" "Publisher" "Iwana"
  WriteRegStr HKLM "${UNINST}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKLM "${UNINST}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINST}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  SetShellVarContext all
  nsExec::Exec 'taskkill /F /IM ${APP}.exe'
  nsExec::Exec 'taskkill /F /IM xray.exe'
  Sleep 400
  Delete "$DESKTOP\${TITLE}.lnk"
  RMDir /r "$SMPROGRAMS\${TITLE}"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKLM "${UNINST}"
  DeleteRegKey HKLM "Software\${APP}"
SectionEnd
