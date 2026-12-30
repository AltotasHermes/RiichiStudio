The Windows Python runtime is sourced unchanged from the supplied Miai
Riichi Viewer 0.91.build261217 archive, excluding its third-party Python
site-packages. Its original LICENSE.txt (including the Microsoft
Distributable Code conditions) accompanies the runtime. These supplemental
reference notices are from the Linux development environment's packages;
they document upstream licenses and are not evidence of the exact source
revisions of the Windows DLLs. Confirm the exact binary build notices
against the original distributor before publishing a release.

OpenSSL 3.5.9 (as identified by strings in the DLL) uses Apache-2.0:
https://openssl-library.org/source/license/
libffi: https://github.com/libffi/libffi/blob/master/LICENSE
zlib: https://zlib.net/zlib_license.html
SQLite: https://sqlite.org/copyright.html

Microsoft Distributable Code: the original Python LICENSE.txt sets out the
redistribution and end-user requirements. For the Microsoft code only,
recipients must observe those conditions, including restrictions on
altering notices, using Microsoft marks to imply endorsement, distribution
for non-Microsoft platforms and unlawful use. No such restriction is
imposed on the Miai model weights, Mikiri, or the Riichi Studio source.
