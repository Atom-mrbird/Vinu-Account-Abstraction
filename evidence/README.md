# Sepolia işlem kanıtı

Ağ: Sepolia, chain ID `11155111`. Test token ve test ETH kullanıldı; ana ağ işlemi değildir.

- [Sponsorun 0,001 test ETH depozitosu](https://sepolia.etherscan.io/tx/0xb63c6a319a19a27d52210943eeccc7444b01abe38ccb8d117c64a72d14e27ca5). İşlem, sponsor X'ten paymaster'a gelir; EntryPoint `Deposited` event'i paymaster hesabına 0,001 ETH depozitoyu kaydeder.
- [Sponsorlu UserOperation işlemi](https://sepolia.etherscan.io/tx/0xbd0a268733fd28d6e5d5d2631464960fc777d1099be8c01270fd4c9e668c0230), blok `12437382`.
- UserOperation hash: `0x34271b6258c4b9efd2cd6046de8944a2f8c264244d32372884300d50bb425890`.
- Etherscan'de kaynak kodu **Exact Match** ile doğrulandı: [SimpleAccount A](https://sepolia.etherscan.io/address/0x19a1A63EcC112DCcADFA57DcA88522e320C3fA53#code), [SponsorPaymaster](https://sepolia.etherscan.io/address/0x7C7Be86c7C0D03bD8c600d0Df3d32D6f3De5B62E#code), [TestToken](https://sepolia.etherscan.io/address/0xE6a7c86c65ac5d08E04245f7959fF0AC04e8890B#code). Doğrulama tarihi: 29 Aralık 2026.
- Sponsor: `0x9606af9377B39c60D75270493D172e9cf75b5245`. Alıcı B: `0xCE85324c60893C42Fa8c2C1F65b926Ce03a3d531`. EntryPoint v0.7: `0x0000000071727De22E5E9d8BAf0edAc6f37da032`.

## Gözlenen sonuçlar

İki `Transfer` event'i aynı UserOperation işlemi içinde A'dan B'ye ayrı ayrı 10 VTT aktardı; B'nin bakiyesi 0'dan 20 VTT'ye çıktı. EntryPoint `UserOperationEvent` başarıyı, A'yı, paymaster'ı ve `actualGasCost = 5772514146318 wei` değerini bildiriyor. Paymaster'ın EntryPoint depozitosu `1000000000000000` wei'den `994227485853682` wei'ye düştü; fark tam olarak bu UserOperation maliyeti. A'nın ETH bakiyesi işlemden önce ve sonra 0 wei idi. Bu, toplam bundler transaction ücretinin değil, ilgili UserOperation için paymaster'a yansıtılan maliyetin kanıtıdır.

## Bağımsız tekrar kontrol

Node 20/22 ve geçmiş blok sorgularını destekleyen bir Sepolia RPC gerekir. Anahtar gerekmez; `.env` dosyasına yalnızca `SEPOLIA_RPC_URL` eklemek veya ortam değişkenini ayarlamak yeterlidir. Komutlar işlem göndermez.

```sh
npm ci
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com npm run verify:evidence
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com npm run verify:deployments
```

İlk komut, receipt ve event'leri, önceki/sonraki blok bakiyelerini `sepolia.json` kaydıyla karşılaştırır. İkinci komut, üç standart JSON girdisini yeniden derler; creation transaction verilerini constructor argümanları ile birebir karşılaştırır, sponsorun depozito işlemi ve EntryPoint event'ini kontrol eder. Bunlar Etherscan'de kaynak yayımlama/doğrulama yerine geçmez. Alıcı veya depozitoya aynı blokta başka işlemler gelirse blok düzeyindeki bakiye farkı tek işlemle eşit olmak zorunda değildir; ilgili event esas alınmalıdır.
