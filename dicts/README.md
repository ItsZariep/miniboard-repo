# MiniBoard Dictionaries

Static keyboard word lists and client-side Hunspell converter for **MiniBoard**.

## Project License

This repository's code and original assets are licensed under the **GNU General Public License v3.0 (GPLv3)** (see `LICENSE`).

## Ported / Derived Word Lists

Some prebuilt word lists in this repository are derived or ported from external linguistic resources and dictionaries (for example, expanded from Hunspell `.dic`/`.aff` files or source word lists for static keyboard use).

When distributing derived word lists, original copyright and license notices must be preserved alongside the converted files.

### Sources

1. **English (US) - SCOWL / Aspell Word Lists (`wordlist.aspell.net/dicts/`)**
   - **Source:** [Aspell Word Lists / SCOWL](http://wordlist.aspell.net/dicts/) (maintained by Kevin Atkinson).
   - **Notes:** Verify the exact copyright and license terms in the specific package/archive you downloaded before redistributing derived files, and place a copy of its license notice in a `licenses/` folder or alongside the word list.

2. **Español - RLA-ES (`sbosio/rla-es`)**
   - **Source:** [RLA-ES on GitHub](https://github.com/sbosio/rla-es) (*Recursos lingüísticos abiertos del español*).
   - **Notes:** Check `LICENSE.md` and the license notices inside the `rla-es` repository/release for the exact terms applying to the dictionary variant you converted, and include those notices when distributing derived lists.

3. **Português - VERO (LibreOffice Extensions)**
   - **Source:** [VERO — Verificador Ortográfico e Hifenizador em Português](https://extensions.libreoffice.org/en/extensions/show/vero-verificador-ortografico-e-hifenizador-em-portugues).
   - **Notes:** Extract the `.oxt` extension archive and review the bundled license/README files to confirm the exact terms for the dictionary files you converted, and include those notices when distributing derived lists.

## Client-Side Conversion

The web interface can also convert Hunspell (`.dic` and `.aff`) files locally in the browser without uploading files to a server. If you convert a dictionary locally for personal use, follow the license terms of that dictionary package, the same terms apply if someone wants to merge external work to this repository.