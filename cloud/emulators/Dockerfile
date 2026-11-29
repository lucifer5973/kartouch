# JARVIS Cloud — image des émulateurs diffusés dans le navigateur (Selkies / LinuxServer.io).
# Construction :  docker build -t jarvis-cloud-emulators:latest cloud/emulators
#
# Uniquement des émulateurs dont la licence autorise un service commercial :
#   RetroArch (GPL-3) + cœurs PPSSPP, PCSX ReARMed, Mupen64Plus-Next, melonDS, Flycast, mGBA, Gambatte, FCEUmm, bsnes
#   PCSX2 (GPL-3, AppImage officielle) · Dolphin (GPL-2+, paquet Debian)
# Aucun BIOS ni jeu dans l'image : le joueur fournit les siens (dossier /bios et /game montés par le gestionnaire).
FROM ghcr.io/linuxserver/baseimage-selkies:debiantrixie

# Version de PCSX2 (https://github.com/PCSX2/pcsx2/releases) — à mettre à jour au besoin.
ARG PCSX2_VERSION=2.4.0
ARG CORES="ppsspp pcsx_rearmed mupen64plus_next melonds flycast mgba gambatte fceumm bsnes"

ENV TITLE="JARVIS Cloud" \
    PIXELFLUX_WAYLAND=false \
    NO_WEBCAM=true

RUN apt-get update \
 && apt-get install -y --no-install-recommends retroarch dolphin-emu curl unzip ca-certificates x11-utils \
 && rm -rf /var/lib/apt/lists/*

# Cœurs libretro (buildbot officiel) et fichiers système libres de PPSSPP (polices…).
RUN mkdir -p /opt/jarvis/cores /opt/jarvis/system \
 && for c in $CORES; do \
      curl -fsSL -o /tmp/core.zip "https://buildbot.libretro.com/nightly/linux/x86_64/latest/${c}_libretro.so.zip" \
      && unzip -oq /tmp/core.zip -d /opt/jarvis/cores && rm /tmp/core.zip || exit 1; \
    done \
 && curl -fsSL -o /tmp/ppsspp.zip https://buildbot.libretro.com/assets/system/PPSSPP.zip \
 && unzip -oq /tmp/ppsspp.zip -d /opt/jarvis/system && rm /tmp/ppsspp.zip

# PCSX2 : AppImage officielle décompressée (pas de FUSE dans un conteneur).
RUN curl -fsSL -o /tmp/pcsx2.AppImage "https://github.com/PCSX2/pcsx2/releases/download/v${PCSX2_VERSION}/pcsx2-v${PCSX2_VERSION}-linux-appimage-x64-Qt.AppImage" \
 && chmod +x /tmp/pcsx2.AppImage && cd /opt && /tmp/pcsx2.AppImage --appimage-extract >/dev/null \
 && mv /opt/squashfs-root /opt/pcsx2 && rm /tmp/pcsx2.AppImage

COPY root/ /
# Fins de ligne Windows (zip ouvert/édité sous Windows) : on les retire, sinon bash refuse le script.
RUN sed -i "s/\r$//" /usr/local/bin/jarvis-launch /defaults/autostart /opt/jarvis/retroarch.cfg \
 && chmod +x /usr/local/bin/jarvis-launch
