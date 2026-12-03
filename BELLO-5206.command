#!/bin/zsh
# Start the design worktree on its original storage origin.
cd -- "${0:A:h}" || exit 1
if [[ -s "$HOME/.nvm/nvm.sh" ]]; then
  source "$HOME/.nvm/nvm.sh"
  nvm use 22 >/dev/null || exit 1
fi
exec npm run dev -- --port 5206 --strictPort --open /
