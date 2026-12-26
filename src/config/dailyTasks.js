/**
 * 每日小任務：每天隨機一項（同一天不變，除非自己按「換一個」），完成後計入寒假成長挑戰。
 * 每項附上相關的仙佛慈語（內容複製自資料庫 daily_quotes，id 是原本的文件 id）；
 * type 為 'Taoqin' 的只顯示給道親，和澆水抽慈語的規則一樣。每項至少要有一則 'non_Taoqin'；
 * taoqinOnly: true 的任務（例如用到三寶的）只會抽給道親，慈語可以全部是 'Taoqin'。
 * 新增任務：在陣列加一筆即可，id 不要改（使用者資料存的是 id）。
 */
export const DAILY_TASKS = [
  {
    id: 'good-words',
    icon: '💬',
    title: '說三句好話',
    description: '真心稱讚或鼓勵三個人，不說客套話',
    quotes: [
      {
        id: 'AoIg0dxMAvw7kEVT4Lez',
        content: '說好話是要出自於內心的真心話，不是虛偽的。如果這個人明明沒有這麼好，為了討好他而說好話，這樣不對，所以我們說實話要發自於內心。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      },
      {
        id: 'PVWVdaOtz5dvPVdST1MG',
        content: '我們講話要有道理，鼓勵別人的、給人家希望、給人家信心的我們多多去闡述；讓人家失望、讓人家傷心、讓人家難過的，不要去講。',
        author: '西湖瘋僧濟公',
        type: 'non_Taoqin'
      },
      {
        id: 'KUN9pKWdEPUSqDzusPRq',
        content: '存好心、說好話、做好事，那麼我們的功與德，就會天天進步。心是地，性是王，性居心地上，心與性合，則好心、好事、好話隨時都在發生。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      }
    ]
  },
  {
    id: 'for-parents',
    icon: '🏠',
    title: '為父母做一件事',
    description: '倒杯水、洗碗、陪聊 10 分鐘，或打一通電話',
    quotes: [
      {
        id: 'OjlxpkiLv3hUU2hjdtl4',
        content: '所謂「子欲養而親不待」，父母的壽命有限，我們盡孝道就要把握時間，當下就是。',
        author: '目犍連尊者',
        type: 'non_Taoqin'
      },
      {
        id: 'YLhmIRHQ6mR1PvJCbsWE',
        content: '我們能盡孝道，讓父母很開心、很歡喜，我們在孝道這方面就沒有缺欠；沒有缺欠，自己就心安理得，以後我們的子孫也會對我們孝順。',
        author: '哪吒太子',
        type: 'non_Taoqin'
      },
      {
        id: '2TIZKa7Bakursho3xRd4',
        content: '改變命運，不是去算命，改變命運，就從我們孝順父母做起；本分做好，自然命運就好。',
        author: '南屏道濟',
        type: 'non_Taoqin'
      }
    ]
  },
  {
    id: 'thanks',
    icon: '🙏',
    title: '說一次感謝',
    description: '對他人說出一件平常沒說出口的感謝',
    quotes: [
      {
        id: 'Y4Kjr75MljU9Io1Zk62B',
        content: '自己想一想，生命有很多的人對我們很好，要常常感恩，也要把自己變成很好的人。',
        author: '藍采和大仙',
        type: 'non_Taoqin'
      },
      {
        id: 'vOd19nZ1BMLY6CP5UJu1',
        content: '我們一切都要感恩，感恩之後，要學習報恩，回報一切對我們有恩的人；不要當冷漠無情的人，這不是修道的人應有的態度。',
        author: '濟公活佛',
        type: 'Taoqin'
      },
      {
        id: 'ZACed57iNXmgX9emWwCJ',
        content: '如果能夠時常懷著感恩的心，我們的福氣就會源源不絕。',
        author: '南極仙翁',
        type: 'non_Taoqin'
      }
    ]
  },
  {
    id: 'no-temper',
    icon: '🌬️',
    title: '今天不發脾氣',
    description: '快生氣時先深呼吸三次',
    quotes: [
      {
        id: '9vYoRGc74RCZy58E6fAr',
        content: '我們做很多事情叫做行功，但是在做事的當下有摩擦不生氣、不退道，這就叫做立德。',
        author: '天然古佛',
        type: 'Taoqin'
      },
      {
        id: 'CnfBnHxV3qdqRM4Sf851',
        content: '心中有愛可以化解仇恨，心中有愛可以原諒別人，心中有愛可以包容，心中有愛不會生氣別人。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      },
      {
        id: 'eGSnyRM71YpW5FRPDr2U',
        content: '用心改毛病、去脾氣，要反省，你會感覺自己越來越進步，感覺你心中的烏煙瘴氣越來越少，才會快樂。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      },
      {
        id: 'pUQN0YP6otIxgnIw9Y3Q',
        content: '我們每個人修心煉性，都要改毛病、去脾氣，都不可馬虎行事，看重每件事，尊重每個眾生，這就是修行。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      }
    ]
  },
  {
    id: 'small-kindness',
    icon: '🤲',
    title: '做一件小善事',
    description: '幫他人拿東西、撿起地上的垃圾、讓路等等',
    quotes: [
      {
        id: 'hQpcz0tBoRKi1FY98lEU',
        content: '人要及時行善、及時改過，未來才會更光明。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      },
      {
        id: '2oa0GkxP4ZmsEmvc1y0n',
        content: '所謂布施，不是都叫你拿錢，給人家一個微笑、一句鼓勵都是布施，能夠適時地幫助人家也是一個布施。所以出錢、出力都是布施。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      },
      {
        id: 'w0oWwnmTna6eGEJ4WhHe',
        content: '做善事不是一定都要拿錢，給家人一個溫馨的家庭、給他人一句很好的鼓勵，都是在做善事，所以要做好人、做善事隨時都可以做。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      }
    ]
  },
  {
    id: 'veg-meal',
    icon: '🥬',
    title: '吃一餐素',
    description: '不與眾生結惡緣',
    quotes: [
      {
        id: 'S1a8UL1f5S8iBWx0dqLA',
        content: '不吃肉就是和眾生斷絕惡緣，現在的天災人禍很多，我們都希望自己能夠平安、健康，就要戒殺，自己的緣分、際遇也會愈來愈好。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      },
      {
        id: 'LFoVDa7a9mr7zQTOmHxN',
        content: '修道第一步就是學習吃素，如此一來我們的命運就會改變。',
        author: '靈妙天尊',
        type: 'non_Taoqin'
      },
      {
        id: '0dP2UgGksgbYxyRbmgHw',
        content: '吃齋營養是夠的，吃齋還要吃出健康，吃出長壽，吃齋還要涵養仁德之心，上天有好生之德，不殺生，養仁德。',
        author: '濟公活佛',
        type: 'Taoqin'
      },
      {
        id: 'cYgel4MRb2wT1PZj7G1h',
        content: '如果天天吃肉殺生，你有讓眾生平安嗎？所以我們要自己平安，就要先讓眾生平安，這是我們躲劫避難的根本。',
        author: '南極仙翁',
        type: 'non_Taoqin'
      }
    ]
  },
  {
    id: 'tidy-up',
    icon: '🧹',
    title: '掃地整理環境',
    description: '掃地、擦桌子或收拾房間，把環境整理乾淨',
    quotes: [
      {
        id: 'QVowyA6ej69S30X2AA4O',
        content: '地上髒了要掃地，心如果髒了也要打掃，掃地掃地掃心地，心地乾淨，心性就能自處，淡泊明志。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      },
      {
        id: 'jquwlfFm3lo3HdlEiRGB',
        content: '打掃佛堂就有功德，掃過的地，有一百個人走過，就跟一百個人結緣，擦佛堂、平香爐，凡是用過的人，都與你結善緣。',
        author: '濟公活佛',
        type: 'Taoqin'
      },
      {
        id: 'SgJwc3vEfQrVG2oW9UOF',
        content: '人生最重要的是找到源頭，找到你根本去路，就會覺得心很定。心定就會靜，靜下來才能處理很多人事物，才能有智慧去面臨一切的灑掃應對。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      }
    ]
  },
  {
    id: 'sanbao-calm',
    icon: '🧘',
    title: '用三寶靜心一分鐘',
    description: '找一個安靜的地方，用三寶靜心一分鐘',
    taoqinOnly: true,
    quotes: [
      {
        id: '77Xk7XVCqpiKA7QQTsfJ',
        content: '心靜不下來的時候，讀不下書的時候，就要閉目養神、守玄，智慧就會開了，因為你知道方向了。',
        author: '龍女',
        type: 'Taoqin'
      },
      {
        id: 'XYdk4lq5t4zYQmDcEDSd',
        content: '我們在恐懼害怕的時候，用三寶守玄、用五字真言讓我們內心安定，加上仙佛的力量，才能夠解決事情，對事情才有正面的幫助，只有緊張、害怕、擔心，對事情是沒幫助的。',
        author: '濟顛和尚',
        type: 'Taoqin'
      },
      {
        id: 'mJgxJ9KZYCKS0vj7s4up',
        content: '心不要亂想，如果有不好的念頭跑出來的時候，可以用默念三寶，用三寶把心降伏下來，開始想觀音菩薩的法相、濟公活佛的法相，想彌勒祖師的法相，讓自己不要去想著那些不好的東西。',
        author: '藍采和大仙',
        type: 'Taoqin'
      },
      {
        id: 'L3buqzJzJzy3HYm1VEiz',
        content: '希望各位徒兒修道以後，時常培養自己的平心靜氣，我們在平心靜氣的時候，智慧才能夠流露出來。',
        author: '湖隱禪師濟公',
        type: 'Taoqin'
      }
    ]
  },
  {
    id: 'repent',
    icon: '🙇',
    title: '懺悔一件事',
    description: '想一件做錯的事，誠心懺悔，寫下以後不再犯的方法',
    quotes: [
      {
        id: 'Nx120VnUW16f1aNSF5Jr',
        content: '「懺悔」是什麼？知道過去做錯了，以後不再犯同樣的錯，這才是真正的懺悔，如果「知錯不改，罪加一等」喔！',
        author: '湖隱禪師濟公',
        type: 'Taoqin'
      },
      {
        id: 'mPL2Cid3a2QL3aKqbPNj',
        content: '聽道理是為了不讓我們做錯事，縱然過去做了，現在知道了，就要好好懺悔，日後不要再犯，上天絕對不殺悔過之人。',
        author: '目犍連尊者',
        type: 'non_Taoqin'
      },
      {
        id: 'dFBjvxaOx4WjkPb2AQGE',
        content: '大家想一想，自己有沒有做錯事？如果有，就要好好的懺悔、反省。衣服髒了，可以用水洗乾淨，我們的身體髒了，也可以用水洗乾淨，但是我們的心靈髒了，只有用道理才能洗乾淨。',
        author: '目犍連尊者',
        type: 'non_Taoqin'
      },
      {
        id: 'QQ1RQaLGib6jlwDHcX6O',
        content: '做錯了肯改過才是真正有勇氣的人。勇敢並非大聲跟人講話，也不是去跟人家鬥爭，真正的勇敢是能面對自己錯誤、改正缺失。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      }
    ]
  },
  {
    id: 'renew-vow',
    icon: '🌟',
    title: '重發一個心愿',
    description: '回想當初立下的心愿，重新發一次愿，想想今天能怎麼做到',
    taoqinOnly: true,
    quotes: [
      {
        id: 'kVOsmuwVUqT4qnoHX2HJ',
        content: '人有善愿天必從之，修道就是要發善愿，立愿了愿，才能回家鄉。所以當我們愿立了，跟著愿去做，有一天一定能夠走到我們想要去的地方，我們的最終目標。',
        author: '濟公活佛',
        type: 'Taoqin'
      },
      {
        id: '3w6ijOtDmJoy7T1WW416',
        content: '大家要發愿，一定要發善愿，每一個人的心念都是好的，才能夠消災劫。',
        author: '靈隱禪師',
        type: 'Taoqin'
      },
      {
        id: 'pm4Bgj8Ot6lCulmShVgH',
        content: '聖賢仙佛是在逆境成就的，修道人如果沒有心愿、志向，沒辦法精進自己，很可能會在人事物的環境中淘汰自我。',
        author: '濟公活佛',
        type: 'Taoqin'
      },
      {
        id: '8WvaXQTFE2A6BkQtinVg',
        content: '不要天天立大志，要立長志，不因沒有時間就拋一旁，趁有此身努力往前走，若無此身時，想辦也辦不成，不要再沉迷，要積極了愿。',
        author: '濟公活佛',
        type: 'non_Taoqin'
      }
    ]
  }
];
