export const chapterCategories = [
  { id: 'cat-food', label: '飲食店/生産者' },
  { id: 'cat-realestate', label: '建築・不動産' },
  { id: 'cat-finance', label: '金融・証券' },
  { id: 'cat-health', label: '特殊サービス' },
  { id: 'cat-business', label: 'ビジネスサービス' }
];

export const defaultPeople = {
  watanabe: { photo: 'member-01.png', name: '渡辺 将基', kana: 'わたなべ まさき', company: '株式会社大向電設', category: '商工業施設電気工事', categoryId: 'cat-realestate', url: 'https://taiko-densetsu.com/', text: '「遊ざる者、働くべからず」をモットーに、栃木県那須塩原市・山形県新庄市で電気工事店を営んでおります。電気工事は難しいですよね？節電をやる？補助金は使える？小さなことでも、一度ご相談ください。', contact: '電気設備工事・エアコン工事' },
  ohashiTomoko: { photo: 'member-04.png', name: '大橋 智子', kana: 'おおはし ともこ', company: '行政書士大橋智子事務所', category: '夢をかなえるまちづくり行政書士', categoryId: 'cat-business', url: 'https://tomoko-dreamtown.jp/', text: '相続・遺言・終活を中心に、任意後見・死後事務など、人生の「もしも」に備えるお手伝いをしています。親の相続が心配な方、遺言を書いておきたい方、ひとり暮らしの将来が不安な方など、家族のこれからを考え始めた方をご紹介ください。', contact: 'カフェやサロン・飲食店、福祉・介護事業・保育施設、建設業' },
  watanabeShota: { photo: 'member-06.png', name: '渡部 翔大', kana: 'わたなべ しょうた', company: 'ファイナンシャルアドバイザー', category: '証券業', categoryId: 'cat-finance', url: 'https://www.jw-advisers.co.jp/', text: '豊かな暮らしを実現するための頼れる伴走者として、お客様に常に寄り添い、将来ビジョンに沿った資産運用・資産保全・お金に関する問題全体に的確なソリューションを提供いたします。', contact: '公認会計士・税理士・不動産業・銀行員・信託銀行員' },
  suga: { photo: 'member-02.png', name: '須賀 修一', kana: 'すが しゅういち', company: '株式会社須賀建設', category: '高性能住宅新築リフォーム', categoryId: 'cat-realestate', url: 'https://sugakensetsu.jp/', text: '冬暖かく夏涼しい。そんな高性能で快適な家に住んでみませんか？新築はもちろん、リフォームでも実現できます。地熱利用２４時間換気で空気もキレイに、おうち時間の充実ならお任せください。', contact: '保険代理店・ファイナンシャルプランナー' },
  shiraishi: { photo: 'member-08.png', name: '白石 龍馬', kana: 'しらいし りょうま', company: '株式会社番町投資不動産', category: '不動産トータルコーディネーター', categoryId: 'cat-realestate', url: 'https://bancho-toushi.co.jp/', text: '不動産を通じて、お客様の資産を最適化。ヒアリングから人生設計、金融機関開拓、物件選定、建築設計、管理、アフターフォロー、相続・資産継承まで一気通貫で展開しています。', contact: '住宅販売・士業・FP・保険業・IFA等' },
  inaba: { photo: 'member-07.png', name: '稲葉 俊桓', kana: 'いなば としゆき', company: '稲葉塗装工業株式会社', category: '建築・塗装', categoryId: 'cat-realestate', url: 'http://inabatosou.com/', text: '『塗装明るい街くり』塗装実績1300棟以上！最先端ハイグレード塗装を安心価格にてご提案します。', contact: '工務店・建設業・不動産業・工場・企業' },
  ijima: { photo: 'member-05.png', name: '飯島 諸', kana: 'いいじま りょう', company: '合同会社ライーブ', category: '残置物撤去', categoryId: 'cat-health', url: 'https://lit.link/uPYRV0vMhvZKXqU7Tdzq6Gk0AP52', text: '残置物撤去、引越しに伴う付帯業務をノンストップで行い、価格・スピード感・窓口統一の安心感をご提供します。', contact: '不動産業・士業・解体業' },
  hashimoto: { photo: 'member-10.png', name: '橋本 悟志', kana: 'はしもと さとし', company: 'タイガーワークス', category: '便利屋', categoryId: 'cat-business', url: 'https://r.goope.jp/tigerworks', text: '電気・ガス・水道インフラや医療系資格も多数持っている買取もできる便利屋です。小さなことから大きなことまで、どんなことでもお気軽にご相談下さい。', contact: '電気・水道・ガス工事・買取・仕入れ・解体・片付け・遺品整理・医療機器メンテナンス' },
  kawata: { photo: 'member-11.png', name: '川田 裕祥', kana: 'かわた ゆうしょう', company: 'エルライズ株式会社', category: '業務改善ITサービス', categoryId: 'cat-business', url: 'https://elrise.co.jp', text: '企業や組織課題に対し、テクノロジー力で柔軟かつ実践的なソリューションを提供しています。経験豊富なエンジニア人材をチーム一員としてご提案・ご提供しています。', contact: '経営コンサルタント・中小企業診断士・ITコンサルタント・OA機器・複合機販売・法人保険営業' },
  ohashiTakao: { photo: 'member-03.png', name: '大橋 孝生', kana: 'おおはし たかお', company: '株式会社エース', category: '内装仕上業', categoryId: 'cat-realestate', url: 'https://www.as-interior.com/', text: '高い技術力と、どんな内装工事にも対応できる幅広い対応力が強みです。技術を最大限に活かした施工で、お客様に信頼とご満足をお届けします。', contact: '不動産屋・事務機器販売店・元請建設業者・そこぬけ楽しい人' },
  ayabe: { photo: 'member-09.png', name: '綾部 篤', kana: 'あやべ あつし', company: 'ファームリンク株式会社', category: '野菜EC販売', categoryId: 'cat-food', url: 'https://qr.paps.jp/zbiPq', text: 'ネット販売を通じてこだわり食材を安心してご購入いただける環境を提供します。新商品の販売先や販売戦略・市場調査のご相談も承ります。', contact: 'スーパーバイヤー・飲食店経営者・食品製造業者・食品生産者・OEM製造業' },
  ueda: { photo: 'Ueda-Yuto.jpg', name: '上田 雄大', kana: 'うえだ ゆうと', company: '株式会社ワンダフルライフ', category: 'ファイナンシャルプランナー', categoryId: 'cat-finance', url: 'https://w-life.co', text: '資産運用を中心に、固定費や保険の見直しを通じて、お客様の夢や目標の実現をサポートしています。大切なのは「何のために資産運用をするのか」。運用の目的が明確でない方や、将来のお金に漠然とした不安を抱えている方をサポートします。', contact: 'ブライダル関係・不動産業・教育関係・車のディーラー' }
};

export const defaultRoles = [
  { id: 'leadership-0', group: 'leadership', title: 'プレジデント', memberId: 'watanabe', order: 0 },
  { id: 'leadership-1', group: 'leadership', title: 'バイスプレジデント', memberId: 'ohashiTomoko', order: 1 },
  { id: 'leadership-2', group: 'leadership', title: '書記兼会計', memberId: 'watanabeShota', order: 2 },
  { id: 'leadership-3', group: 'leadership', title: 'エデュケーションコーディネーター', memberId: 'suga', order: 3 },
  { id: 'support-0', group: 'support', title: 'ビジターホストコーディネーター、メンターコーディネーター', memberId: 'shiraishi', order: 0 },
  { id: 'support-1', group: 'support', title: 'グロースコーディネーター', memberId: 'hashimoto', order: 1 },
  { id: 'support-2', group: 'support', title: 'WEBマスター', memberId: 'kawata', order: 2 },
  { id: 'support-3', group: 'support', title: 'イベント委員長', memberId: 'inaba', order: 3 },
  { id: 'support-4', group: 'support', title: 'BCP委員', memberId: 'ijima', order: 4 },
  { id: 'support-5', group: 'support', title: '推薦のことば担当', memberId: 'watanabeShota', order: 5 },
  { id: 'support-6', group: 'support', title: 'ビジターホスト', memberId: 'ueda', order: 6 },
  { id: 'membership-0', group: 'membership', title: 'メンバーシップ委員評価担当', memberId: 'ayabe', order: 0 },
  { id: 'membership-1', group: 'membership', title: 'メンバーシップ委員規定運用担当', memberId: 'hashimoto', order: 1 },
  { id: 'membership-2', group: 'membership', title: 'メンバーシップ委員審査担当', memberId: 'ohashiTakao', order: 2 },
  { id: 'membership-3', group: 'membership', title: 'メンバーシップ委員ディベロップメント担当', memberId: 'inaba', order: 3 }
];

export const defaultSupporters = {
  'ambassador-nozue': { name: '野末 美由紀', kana: 'のずえ みゆき', chapter: 'ダイヤモンド', title: 'アンバサダー', company: '合同会社BULA Earth', category: '未来に優しい英語ナビゲーター', photo: 'member-12.png', url: 'https://bula-earth.com/', text: '英語を通じてお客様の「世界への可能性」を広げます。ヒアリングから現状分析、学習プラン設計、シャドーイング等の実践、外国人講師レッスンまで一人ひとりに伴走。経営者のビジネス英語から学生の英検・留学まで、「話せる英語」を身につけ未来の選択肢を広げるコーチングを提供します。', contact: '経営者・士業・学校関係者・大学関係者・人事担当者・留学関連・海外事業を行う企業', order: 0 },
  'ambassador-sakamoto': { name: '坂本 英典', kana: 'さかもと ひでのり', chapter: 'DREAM BIG', title: 'アンバサダー', company: '株式会社さかもと', category: 'オンリーワントイレ', photo: 'member-13.png', url: 'https://bidocoro.jp/', text: '世界的にも優れた日本のトイレに、日本の伝統色という付加価値をまとわせました。最上級グレードは漆、漆芸を施します。「BIDOCORO（ビドコロ）」がもたらす価値は「驚きと感動」「日本伝統文化の体感」そして「トイレを大切にする心を育む」。', contact: 'インバウンド向けホテル・旅館・飲食店・民泊経営者。また、それらの施設を設計・デザインする建築関連の会社。', order: 1 }
};

export const roleGroups = [
  { id: 'leadership', label: 'リーダーシップチーム' },
  { id: 'support', label: 'サポートチーム' },
  { id: 'membership', label: 'メンバーシップ委員会' }
];
