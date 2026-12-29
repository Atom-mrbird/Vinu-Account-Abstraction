# Demo ve doğrulama

Demo videosu bu depoya dahil edilmez; ayrıca teslim edilir. Video, daha önce Sepolia'da gerçekten gerçekleştirilmiş sponsorlu batch işleminin ve doğrulama çıktılarının Türkçe anlatımlı gösterimidir. Video yeni bir zincir işlemi yapmaz; anahtar gösterilmez. Ayrıntılar ve doğrulanmış Etherscan bağlantıları `README.md` ile `evidence/README.md` içindedir.

## Tek komutla yerel demo

```sh
npm ci
npm run demo:full
```

Geçici yerel ağda bağımsız sponsor ve hesap sahibi, EntryPoint, hesap, paymaster ve token oluşturulur. Sponsor depozitosu ve stake fonlanır; A'ya token basılır; iki transferli UserOperation çalıştırılır ve EntryPoint makbuzundaki başarı, sender, paymaster ve gerçek `actualGasCost` kontrol edilir. Komut başarılıysa JSON çıktısında `success`, `transactionHash`, `userOpHash`, `sponsor` ve `actualGasCost` yer alır; hata olursa sıfırdan farklı durum koduyla çıkar. Yerel mod gerçek bir harici bundler çalıştırmaz ve ana ağa bağlanmaz.

## Sepolia: yeni test işlemi

Sadece ayrı, izole test hesapları ve ücretsiz test ETH kullanın. `.env.example` dosyasından özel `.env` hazırlayın; sponsorun test ETH'si olmalı ve `SEPOLIA_RPC_URL`, `BUNDLER_RPC_URL`, `ENTRY_POINT_ADDRESS`, `PRIVATE_KEY`, `ACCOUNT_OWNER_PRIVATE_KEY` ve `RECIPIENT_ADDRESS` ayarlanmalıdır. Anahtarları kimseyle paylaşmayın veya repoya koymayın.

```sh
# Bu komut yeni sözleşmeler dağıtır ve yeni test ETH harcar.
npm run demo:sepolia:full
```

Bu komut ön kontrollerden sonra yeni dağıtımı, sponsorun depozito/stake fonlamasını ve gerçek bundler üzerinden sponsorlu UserOperation'ı çalıştırır. Hata durumunda durur; kısmi dağıtımda tekrar denemeden önce zinciri kontrol edin. Mevcut teslim kanıtını değiştirmez ve kayıttaki işlem hash'i farklıdır.

## Mevcut kanıtı tekrar kontrol

İşlem göndermeden, geçmiş blokları destekleyen bir Sepolia RPC ile:

```sh
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com npm run verify:evidence
SEPOLIA_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com npm run verify:deployments
```

`npm run export:verification` Etherscan girdilerini hazırlar, kaynak yayımlamaz. Üç mevcut sözleşme Etherscan'de doğrulandı.
