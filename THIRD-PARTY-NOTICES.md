# Third-party notices

Riichi Studio uses the components listed below. Their license notices are included with the source and packaged application. The project license does not replace these terms.

| Component | Author | License |
| --- | --- | --- |
| [majiang-core](https://github.com/kobalab/majiang-core) 1.4.1 | Satoshi Kobayashi | [MIT](licenses/majiang-core.txt) |
| [majiang-ai](https://github.com/kobalab/majiang-ai) 1.3.0 | Satoshi Kobayashi | [MIT](licenses/majiang-ai.txt) |
| [riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) | FluffyStuff | [Public domain / CC0](public/tiles/LICENSE.md) |

The vendored core includes Tenhou scoring adaptations and scoring-decomposition data. Tile graphics retain their original artwork. Editor-specific export paths have been removed from the SVG metadata.

The portable build includes the Electron runtime. Electron and Chromium license files accompany that runtime. Their notices are included in the packaged executable.

## Bundled Mikiri integration (Windows x64)

Miai Mahjong by nanomena — https://riichi.miai.moe/

- Mikiri v2612 by nanomena, MIT. Original license: `mikiri-runtime/resources/Licenses/Mikiri-MIT.txt`. Source: https://github.com/nanomena/mikiri/tree/v2612
- Unmodified 4-player Miai model `riichi-4p-2612.safetensors`, Miai Model License 1.0. Original license: `mikiri-runtime/resources/Licenses/MODEL-LICENSE.txt`. The weights remain under that license alone; the project MIT license does not apply to them.
- Windows CPython 3.12 runtime, copied from the supplied Viewer distribution without its third-party site-packages. Its original license, including Microsoft Distributable Code conditions, is in `mikiri-runtime/resources/python/LICENSE.txt`. Additional reference notices under `licenses/python-runtime/` are for upstream licensing review; verify exact DLL build notices before public publication.
- Original attribution: `mikiri-runtime/resources/Licenses/Miai.txt`. The Viewer application, user interface, and Python application code are not included. No model modifications or distillation were performed.
