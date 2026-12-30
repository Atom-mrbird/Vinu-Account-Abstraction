# ERC-4337 sponsorlu token transferi

Vinu Digital görevi için ERC-4337 EntryPoint v0.7, ayrı sahibi olan bir akıllı hesap (A), alıcı EOA (B) ve sponsor X. Batch ile iki ERC-20 transferi tek UserOperation içinde atomik gerçekleşir. Sponsorun EntryPoint depozitosu gas için kullanılır. Hardhat, ethers.js, OpenZeppelin ve `@account-abstraction/contracts` referans sürümü 0.7.0 kullanılır.

## Durum

Yerel ağdaki 10 test ve yerel demo geçti. Sepolia'da gerçek Pimlico bundler üzerinden, iki transferi içeren tek bir sponsorlu UserOperation başarıyla gerçekleştirildi. [Zincir kanıtı](evidence/README.md), gerçek işlem bağlantıları ve tekrar doğrulanabilir ölçümler pakettedir. Üç sözleşmenin kaynakları Etherscan'de **Exact Match** ile doğrulandı: [SimpleAccount](https://sepolia.etherscan.io/address/0x19a1A63EcC112DCcADFA57DcA88522e320C3fA53#code), [SponsorPaymaster](https://sepolia.etherscan.io/address/0x7C7Be86c7C0D03bD8c600d0Df3d32D6f3De5B62E#code) ve [TestToken](https://sepolia.etherscan.io/address/0xE6a7c86c65ac5d08E04245f7959fF0AC04e8890B#code). Doğrulama girdileri [burada](verification/README.md). Demo videosu bu depoya dahil edilmez; ayrıca teslim edilir. Video, gerçek işlemin ve zincirden yeniden doğrulanan kanıtın anlatımlı gösterimidir; kayıtta yeni işlem gönderilmez. Bu kod denetlenmiş veya üretime hazır değildir.

## Sepolia teslim kanıtı

Ağ: **Sepolia** (`chainId: 11155111`). Aşağıdaki üç sözleşmenin kaynakları 29 Aralık 2026 tarihinde Etherscan'de **Source Code Verified — Exact Match** olarak doğrulandı:

| Sözleşme | Doğrulanmış adres |
|---|---|
| SimpleAccount (A) | [`0x19a1A63EcC112DCcADFA57DcA88522e320C3fA53`](https://sepolia.etherscan.io/address/0x19a1A63EcC112DCcADFA57DcA88522e320C3fA53#code) |
| SponsorPaymaster | [`0x7C7Be86c7C0D03bD8c600d0Df3d32D6f3De5B62E`](https://sepolia.etherscan.io/address/0x7C7Be86c7C0D03bD8c600d0Df3d32D6f3De5B62E#code) |
| TestToken (VTT) | [`0xE6a7c86c65ac5d08E04245f7959fF0AC04e8890B`](https://sepolia.etherscan.io/address/0xE6a7c86c65ac5d08E04245f7959fF0AC04e8890B#code) |

**Başarılı sponsorlu batch işlemi:** [Sepolia Etherscan işlem makbuzu](https://sepolia.etherscan.io/tx/0xbd0a268733fd28d6e5d5d2631464960fc777d1099be8c01270fd4c9e668c0230), transaction hash `0xbd0a268733fd28d6e5d5d2631464960fc777d1099be8c01270fd4c9e668c0230`, blok `12437382`. Tek UserOperation içinde iki transferle alıcıya toplam 20 VTT gönderildi.

### Sponsorun gas ödeme kanıtı

1. Sponsor X `0x9606af9377B39c60D75270493D172e9cf75b5245`, [fonlama işleminde](https://sepolia.etherscan.io/tx/0xb63c6a319a19a27d52210943eeccc7444b01abe38ccb8d117c64a72d14e27ca5) Paymaster'ın EntryPoint depozitosuna **0,001 Sepolia ETH** yatırdı. Makbuzdaki `Deposited` olayı fonlamayı doğrular.
2. Başarılı işlem makbuzunda EntryPoint `0x0000000071727De22E5E9d8BAf0edAc6f37da032` tarafından yayımlanan `UserOperationEvent` (blok log index `461`), UserOp `0x34271b6258c4b9efd2cd6046de8944a2f8c264244d32372884300d50bb425890` için `success = true`, `paymaster = 0x7C7Be86c7C0D03bD8c600d0Df3d32D6f3De5B62E` ve **`actualGasCost = 5772514146318 wei`** (0,000005772514146318 test ETH) bildirir.
3. Paymaster EntryPoint depozitosu işlem bloğu öncesinde `1000000000000000 wei`, sonrasında `994227485853682 wei` idi; `5772514146318 wei` fark, ilgili olayın maliyetine eşittir. A'nın ETH bakiyesi işlem öncesi ve sonrası `0 wei` idi; bu, olay ve depozito kanıtını destekler ama tek başına sponsor ödemesini kanıtlamaz.

Bundler `0x4337020cB6dfFD11d09Fd0E3768f9C1f968a7f81` dış Ethereum işlemini EntryPoint'e göndermiştir. Dış işlemin toplam gas ücreti ile `UserOperationEvent.actualGasCost` aynı kavram değildir; burada sponsorun karşıladığı, ilgili UserOperation için Paymaster depozitosuna yansıtılan maliyettir. Tüm ETH değerleri test ağına aittir. Makbuz ve tarihsel bakiyeler `SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com npm run verify:evidence` ile salt okunur tekrar kontrol edilebilir. Ayrıntılar: [evidence/README.md](evidence/README.md).

## Hızlı başlangıç

Node.js 20/22 LTS ve npm gerekir.

```sh
npm ci
npm test
npm run demo:full
```

`npm run demo:full` tek komutla geçici Hardhat ağı ve üç ayrı yerel imzalayıcı hazırlar; EntryPoint ve üç sözleşmeyi dağıtır, sponsorun test bakiyesinden paymaster depozitosu/stake kurar, TestToken basar, iki transferli UserOperation'ı gönderir ve sonucu doğrular. Çıktıda `success`, `transactionHash`, `userOpHash`, `sponsor` ve makbuzdaki `UserOperationEvent` üzerinden gerçek `actualGasCost` (wei) bulunur. Hata durumunda komut sıfırdan farklı kodla çıkar. Bu varsayılan akış gerçek bir harici bundler kullanmaz ve halka açık ağa işlem göndermez; yerel adres veya hash'i Sepolia kanıtı olarak sunmayın.

## Tasarım ve sınırlar

- `SimpleAccount`, referans `BaseAccount` üzerinden `IAccount.validateUserOp`, owner imzası ve yalnız owner/EntryPoint çağrılı `execute` ve `executeBatch` kullanır. İmza, OpenZeppelin ECDSA ile kontrol edilir; nonce EntryPoint tarafından yönetilir.
- `SponsorPaymaster`, onaylı hesapları ve UserOp başına üst maliyeti denetler. Ayrıca her UserOp'un **azami olası maliyetini** toplam bütçeden kalıcı olarak rezerve eder. Bu muhafazakârdır: gerçek ücret düşük olsa bile fark iade edilmez; operasyon başarısız olsa da rezervasyon kalır. Owner bütçeyi değiştirebilir, fakat tahsis edilen toplamın altına indiremez. Bu politika dönemsel kota veya gerçek harcama hesabı değildir.
- EntryPoint, paymaster depozitosunu kontrol edip ön provizyon ayırır. Paymaster, validation aşamasında kendi storage'ını kullandığından standart bundler politikaları stake gerektirebilir; kurulum 0,001 Sepolia ETH depozito ve 0,001 Sepolia ETH stake ayırır. Stake'i çözmek için önce `unlockStake`, ardından en az 86.400 saniye geçince `withdrawStake` gerekir. Bundler daha yüksek stake isteyebilir. Başarısız işlemler de sponsor gas tüketebilir.
- `scripts/bundler.js`, ERC-4337 RPC `eth_supportedEntryPoints`, `eth_estimateUserOperationGas`, `eth_sendUserOperation` ve `eth_getUserOperationReceipt` kullanır; gas tahminlerine %20 emniyet marjı ekler. Node ile bundler chain ID'si eşleşmeli; EntryPoint bundler tarafından desteklenmelidir. PostOp kullanılmaz. Tahminler, minimum ücretler, stake/reputation kuralları ve ağ koşulları sağlayıcıya göre değişebilir.
- Doğrudan owner çağrısına dayalı yerel tahmin yalnız `demo:local` içindir; Sepolia demosu harici bundler kullanır. Testlerde bundler RPC'si taklit edilir; ayrıca gerçek Pimlico bundler ile Sepolia'da bir işlem tamamlanmıştır. Pimlico'nun isteğe bağlı ücret önerisi varsa alınır; yoksa ağ ücret verisi kullanılır.
- Paymaster allowlist ve bütçe sağlar ama çağrı hedefi/selector veya hız limiti, süreli onay, bağımsız güvenlik denetimi ve üretim izleme yoktur. Genel servise açmayın.

## Gerçek yerel bundler için isteğe bağlı test

Docker ve internet gerekir. Pimlico'nun yerel Anvil/Alto kurulumunu temel alır; imajların indirilmesi büyük olabilir. İmaj etiketleri pinlenmediğinden güvenilir bir sürüm/digest belirleyerek yeniden doğrulayın. Sadece loopback portları açılır; yalnız Anvil'in **herkesçe bilinen yerel test anahtarları** kullanılır. `safe-mode: false`, gerçek bundler'ın tüm güvenlik/validation kurallarını doğrulamaz.

```sh
node test-bundler/setup.js
docker compose -p vinu-aa-local -f test-bundler/compose.yml up -d
npm run demo:bundler-local
docker compose -p vinu-aa-local -f test-bundler/compose.yml down
```

Bu ortamın imaj indirmesi bu çalışmada tamamlanamadı; komutların başarılı olduğu iddia edilmez. Oluşan `test-bundler/alto-config.json` sadece geliştirme içindir ve git dışında tutulur.

## Sepolia hazırlığı

Yalnız izole test cüzdanları ve ücretsiz Sepolia ETH kullanın. Ana ağ kullanmayın; gerçek varlık taşıyan cüzdan anahtarlarını kullanmayın. `.env` dosyasını asla repoya, sohbete veya loga koymayın ve dosya izinlerini sınırlayın. Birbirinden farklı sponsor ve hesap sahibi ile kontrolünüzde ayrı bir alıcı EOA gerekir.

```sh
cp .env.example .env
chmod 600 .env
# .env: SEPOLIA_RPC_URL, BUNDLER_RPC_URL, PRIVATE_KEY,
# ACCOUNT_OWNER_PRIVATE_KEY, RECIPIENT_ADDRESS, ENTRY_POINT_ADDRESS
# YENİ test dağıtımı ve işlem oluşturur, test ETH harcar:
npm run demo:sepolia:full
# İsteğe bağlı: doğrulama dosyalarını üretir, kaynak göndermez:
npm run export:verification
```

`demo:sepolia:full` tek komutla önce yeni bir Sepolia dağıtımı ve sponsor fonlaması yapar, ardından gerçek bundler'a yeni bir UserOperation gönderir; mevcut kanıtı doğrulamak için bunu çalıştırmayın. Yalnızca kullanıcının denetimindeki izole test hesaplarını ve test ETH kullanın. `ENTRY_POINT_ADDRESS` bundler'ın desteklediği, güvenilir v0.7 adresi olmalıdır. Dağıtım yalnızca chain ID 11155111 üzerinde çalışır; sponsorun 0,002 test ETH ve tahmini dağıtım gas rezervi olup olmadığını kontrol eder. Yeni adresler git dışındaki `deployments/sepolia.json` içine yazılır. Bu teslimdeki kaynak doğrulama girdileri ve mevcut dağıtıma ait herkese açık kanıtlar sırasıyla `verification/` ve `evidence/` içindedir. Kısmi dağıtım hatasında yeni bir deploy yapmadan önce zincirdeki işlemleri kontrol edin. Stake ve depozito gas dışında ayrı test fonlarıdır.

`export:verification` komutu Etherscan standard JSON girdilerini, tam derleyici sürümünü ve ABI-kodlu constructor argümanlarını üretir; sözleşmeleri kendisi **doğrulamaz**. Bu dağıtımın üç sözleşmesi ayrıca Etherscan'de doğrulandı; bağlantılar yukarıda ve kanıt dosyasındadır. Başarılı işlemin `UserOperationEvent` paymaster ve `actualGasCost` alanlarını, EntryPoint depozitosundaki değişimi ve ERC-20 transfer loglarını birlikte inceleyin. Depozito farkı eşzamanlı başka işlemler varsa tek bir UserOp'a eşit olmayabilir; event/receipt esas alınmalıdır.

## Teslim kontrol listesi

- [x] Sözleşmeler, batch, testler, betikler ve README yerel pakette.
- [x] Bağımsız demo sahibi ve sponsor; kontrol edilebilir alıcı adresi yapılandırılabilir.
- [x] Kullanılan npm sürümlerinde derleme ve 10 yerel test geçti; `npm audit` anlık sonucu 0 kritik, 0 yüksek, 3 orta, 12 düşük. Transitive `tmp` ve `serialize-javascript` sürümleri override edildi; uyumluluk yerelde test edildi, kapsamlı güvenlik denetimi yerine geçmez.
- [x] Gerçek Pimlico bundler ile Sepolia UserOperation ve dinamik gas tahmini.
- [x] Sepolia dağıtımı, işlem hash'i ve sponsor depozito/ödeme kanıtı.
- [x] Demo videosu hazırlandı; bu depoda bulunmaz ve ayrıca teslim edilmelidir.
- [ ] Demo videosunun inceleyiciye iletilmesi doğrulanmadı.
- [x] Üç Sepolia sözleşmesi Etherscan'de kaynak doğrulamasından geçti (Exact Match).
- [x] [GitHub deposu](https://github.com/Atom-mrbird/Vinu-Account-Abstraction) herkese açık yayımlandı.
- [ ] İnceleyiciye teslimin gönderilmesi doğrulanmadı.

## Kaynaklar

- https://eips.ethereum.org/EIPS/eip-4337
- https://eips.ethereum.org/EIPS/eip-7769
- https://eips.ethereum.org/EIPS/eip-7562
- https://docs.pimlico.io/guides/how-to/testing/docker
