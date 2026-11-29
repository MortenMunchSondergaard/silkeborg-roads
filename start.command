#!/bin/zsh
# Dobbeltklik for at starte spillet (kræver Node).
cd "$(dirname "$0")"
(sleep 1; open "http://localhost:8777") &
exec node server.js
