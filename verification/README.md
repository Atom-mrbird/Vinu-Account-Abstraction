# Etherscan kaynak doğrulaması

Üç sözleşmenin aşağıdaki azaltılmış standart JSON girdileri Etherscan'e gönderildi ve 29 Aralık 2026 tarihinde kaynakları **Exact Match** ile doğrulandı. Kaynaklar Etherscan'de herkese açıktır. GitHub yayını depo sahibinin ayrı onayını gerektirir.

Her sözleşme için Sepolia'da `Solidity (Standard-Json-Input)` seçin. Derleyici `v0.8.23+commit.f704f362`, optimizer açık ve 200 run, `viaIR: true`, EVM `paris`; ayarlar JSON dosyasında zaten vardır. `contracts.json` tam dosya adı, sözleşme adı, adres ve `0x` önekli ABI-kodlu constructor argümanlarını içerir; Etherscan arayüzü öneksiz isterse `0x` önekini çıkarın. Lisanslar, hesap ve paymaster için GPL-3.0; token için MIT'dir.

| Sözleşme | Adres | Girdi |
|---|---|---|
| SimpleAccount | `0x19a1A63EcC112DCcADFA57DcA88522e320C3fA53` | `minimized/SimpleAccount.json` |
| SponsorPaymaster | `0x7C7Be86c7C0D03bD8c600d0Df3d32D6f3De5B62E` | `minimized/SponsorPaymaster.json` |
| TestToken | `0xE6a7c86c65ac5d08E04245f7959fF0AC04e8890B` | `minimized/TestToken.json` |

`minimized/` klasörü, her sözleşme için yalnızca kendisini ve derleme bağımlılıklarını içeren, Etherscan'e gönderilen standart JSON dosyalarıdır. `npm run verify:deployments` tam ve azaltılmış girdileri ayrı ayrı derler; creation bytecode ve constructor argümanlarını başarılı Sepolia deployment transaction'larının girdisiyle eksiksiz karşılaştırır. Bu yerel kontrol Etherscan doğrulaması değildir. `npm run export:verification` tam girdileri derleme bilgilerinden yeniden üretir; varsayılan olarak yerel `deployments/sepolia.json`, yoksa teslimdeki `evidence/sepolia.json` kullanılır. Başka bir dağıtım seçilirse kayıtları ve adresleri ayrıca kontrol edin.
