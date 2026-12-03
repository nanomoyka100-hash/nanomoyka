// Категории кузова задают цену. m=мини, s=седан/хэтчбек, c=кроссовер, j=внедорожник, v=минивэн, p=пикап
export const CATEGORIES = ['mini', 'sedan', 'crossover', 'suv', 'minivan', 'pickup'];
const CODE = { m: 'mini', s: 'sedan', c: 'crossover', j: 'suv', v: 'minivan', p: 'pickup' };

const RAW = {
  'Chevrolet': 'Spark:m,Matiz:m,Nexia 2:s,Nexia 3:s,Cobalt:s,Gentra:s,Lacetti:s,Onix:s,Monza:s,Malibu:s,Tracker:c,Captiva:c,Equinox:c,Orlando:v,Damas:v,Labo:p,Trailblazer:j,Traverse:j,Tahoe:j',
  'BYD': 'Seagull:m,Dolphin:s,Qin Plus:s,Chazor:s,Seal:s,Han:s,Yuan Up:c,Song Plus:c,Song Pro:c,Sea Lion 07:c,Tang:j,Leopard 5:j,D9:v',
  'Chery': 'Arrizo 6:s,Arrizo 8:s,Tiggo 2 Pro:c,Tiggo 4 Pro:c,Tiggo 7 Pro:c,Tiggo 8 Pro:j,Tiggo 9:j',
  'Jetour': 'Dashing:c,X50:c,X70:j,X70 Plus:j,X90 Plus:j,T1:j,T2:j',
  'Li Auto': 'L6:c,L7:j,L8:j,L9:j,i6:c,i8:j,Mega:v',
  'Kia': 'Picanto:m,Rio:s,Cerato:s,K5:s,K8:s,Sonet:c,Seltos:c,Sportage:c,Sorento:j,Mohave:j,Carnival:v',
  'Hyundai': 'i10:m,Accent:s,Elantra:s,Sonata:s,Grandeur:s,Creta:c,Tucson:c,Santa Fe:j,Palisade:j,Staria:v',
  'Toyota': 'Yaris:m,Corolla:s,Camry:s,Avalon:s,Corolla Cross:c,RAV4:c,Highlander:j,Prado:j,Land Cruiser 200:j,Land Cruiser 300:j,Alphard:v,Hiace:v,Hilux:p',
  'BMW': '3 Series:s,5 Series:s,7 Series:s,i4:s,X1:c,X3:c,X4:c,X5:j,X6:j,X7:j',
  'Mercedes-Benz': 'A-Class:s,C-Class:s,E-Class:s,S-Class:s,GLA:c,GLB:c,GLC:c,GLE:j,GLS:j,G-Class:j,V-Class:v,Sprinter:v',
  'Audi': 'A3:s,A4:s,A6:s,A8:s,Q3:c,Q5:c,Q7:j,Q8:j',
  'Lexus': 'ES:s,IS:s,LS:s,NX:c,RX:c,GX:j,LX:j,LM:v',
  'Volkswagen': 'Polo:s,Jetta:s,Passat:s,ID.3:s,ID.4:c,ID.6:j,Tiguan:c,Touareg:j,Caravelle:v,Amarok:p',
  'Skoda': 'Rapid:s,Octavia:s,Superb:s,Kamiq:c,Karoq:c,Kodiaq:j',
  'Haval': 'Jolion:c,M6:c,F7:c,H6:c,Dargo:c,H9:j',
  'Tank': '300:j,400:j,500:j',
  'GWM': 'Poer:p,Wingle:p,Ora 03:s',
  'Changan': 'Alsvin:s,Eado:s,CS35 Plus:c,CS55 Plus:c,UNI-T:c,CS75 Plus:c,CS95:j,UNI-K:j,Hunter:p',
  'Deepal': 'SL03:s,L07:s,S07:c,G318:j',
  'Geely': 'Emgrand:s,Preface:s,Coolray:c,Atlas:c,Tugella:c,Monjaro:j,Okavango:j',
  'Zeekr': '001:s,007:s,X:c,7X:c,009:v',
  'Exeed': 'LX:c,TXL:c,RX:c,VX:j',
  'Omoda': 'S5:s,C5:c',
  'Jaecoo': 'J7:c,J8:j',
  'Leapmotor': 'T03:m,C01:s,C10:c,C11:c,C16:j',
  'Xpeng': 'P5:s,P7:s,G6:c,G9:j,X9:v',
  'Xiaomi': 'SU7:s,YU7:c',
  'Voyah': 'Passion:s,Free:c,Dream:v',
  'Hongqi': 'H5:s,H9:s,HS5:c,E-HS9:j,HQ9:v',
  'GAC': 'Empow:s,Aion S:s,Aion Y:c,GS3:c,GS4:c,GS8:j,M8:v',
  'Dongfeng': 'Shine:s,Nammi 01:m,AX7:c,580:c,Rich:p',
  'JAC': 'J7:s,S3:c,S7:j,T6:p,T8:p',
  'MG': 'MG5:s,ZS:c,HS:c,RX8:j',
  'Nissan': 'Sunny:s,Sentra:s,Altima:s,Qashqai:c,X-Trail:c,Pathfinder:j,Patrol:j,Navara:p',
  'Mitsubishi': 'Attrage:s,Lancer:s,ASX:c,Outlander:c,Pajero:j,Montero Sport:j,L200:p',
  'Mazda': '3:s,6:s,CX-5:c,CX-9:j',
  'Honda': 'Civic:s,Accord:s,HR-V:c,CR-V:c,Pilot:j',
  'Genesis': 'G70:s,G80:s,G90:s,GV70:c,GV80:j',
  'Infiniti': 'Q50:s,QX50:c,QX60:j,QX80:j',
  'Tesla': 'Model 3:s,Model S:s,Model Y:c,Model X:j,Cybertruck:p',
  'Porsche': 'Panamera:s,Taycan:s,911:s,Macan:c,Cayenne:j',
  'Land Rover': 'Evoque:c,Velar:c,Range Rover Sport:j,Range Rover:j,Defender:j',
  'Volvo': 'S60:s,S90:s,XC40:c,XC60:c,XC90:j',
  'Ford': 'Focus:s,Mondeo:s,Kuga:c,Explorer:j,Transit:v,Ranger:p',
  'Daewoo': 'Tico:m,Matiz:m,Nexia:s,Gentra:s,Damas:v',
  'Ravon': 'R2:m,R4:s,Nexia R3:s,Gentra:s',
  'Lada': 'Granta:s,Vesta:s,Priora:s,2107:s,Niva:c,Largus:v',
  'GAZ': 'Volga:s,GAZelle:v',
  'UAZ': 'Patriot:j,Hunter:j,Pickup:p,452:v',
  'Isuzu': 'MU-X:j,D-Max:p',
};

export const BRANDS = Object.entries(RAW).map(([name, list]) => ({
  name,
  models: list.split(',').map((item) => {
    const i = item.lastIndexOf(':');
    return [item.slice(0, i), CODE[item.slice(i + 1)]];
  }),
}));

// Стартовые цены в сумах: мини, седан, кроссовер, внедорожник, минивэн, пикап.
// Это примерные значения — меняются в главной админке.
const svc = (icon, duration, ru, uz, en, zh, dru, duz, den, dzh, prices) => ({
  icon, duration,
  name: { ru, uz, en, zh },
  descr: { ru: dru, uz: duz, en: den, zh: dzh },
  prices: Object.fromEntries(CATEGORIES.map((c, i) => [c, prices[i] * 1000])),
});

export const SERVICES = [
  svc('💧', 20, 'Экспресс-мойка', 'Tezkor yuvish', 'Express wash', '快速洗车',
    'Кузов, пена, сушка', 'Kuzov, ko‘pik, quritish', 'Body, foam, drying', '车身、泡沫、擦干',
    [30, 40, 50, 60, 60, 55]),
  svc('✨', 45, 'Комплексная мойка', 'To‘liq yuvish', 'Full wash', '精洗套餐',
    'Кузов, салон, коврики, стёкла', 'Kuzov, salon, gilamchalar, oynalar', 'Body, interior, mats, glass', '车身、内饰、脚垫、玻璃',
    [60, 70, 90, 110, 110, 100]),
  svc('🧽', 180, 'Химчистка салона', 'Salonni kimyoviy tozalash', 'Interior dry cleaning', '内饰深度清洁',
    'Сиденья, потолок, двери, пол', 'O‘rindiqlar, shift, eshiklar, pol', 'Seats, roof, doors, floor', '座椅、顶棚、车门、地板',
    [300, 350, 450, 550, 600, 400]),
  svc('💎', 150, 'Полировка кузова', 'Kuzovni jilolash', 'Body polishing', '车身抛光',
    'Блеск и удаление мелких царапин', 'Yaltiroqlik va mayda chiziqlarni yo‘qotish', 'Shine and light scratch removal', '增亮并去除细微划痕',
    [300, 400, 500, 600, 600, 550]),
  svc('⚙️', 30, 'Мойка двигателя', 'Dvigatelni yuvish', 'Engine wash', '发动机清洗',
    'Безопасная очистка моторного отсека', 'Motor bo‘limini xavfsiz tozalash', 'Safe engine bay cleaning', '安全清洁发动机舱',
    [50, 60, 70, 80, 80, 80]),
  svc('🛡️', 20, 'Жидкий воск', 'Suyuq mum', 'Liquid wax', '液体打蜡',
    'Защита и блеск после мойки', 'Yuvishdan keyin himoya va yaltiroqlik', 'Protection and shine', '洗后保护增亮',
    [30, 35, 45, 55, 55, 50]),
  svc('🌧️', 30, 'Антидождь', 'Yomg‘irga qarshi qoplama', 'Rain repellent', '玻璃驱水',
    'Обработка стёкол', 'Oynalarga ishlov berish', 'Glass treatment', '玻璃镀膜处理',
    [50, 60, 70, 80, 90, 70]),
  svc('🛞', 10, 'Чернение шин', 'Shinalarni qoraytirish', 'Tyre shine', '轮胎上光',
    'Насыщенный цвет резины', 'Rezinaga to‘q rang', 'Deep black tyres', '轮胎恢复亮黑',
    [10, 15, 20, 25, 20, 20]),
  svc('🏆', 360, 'Керамическое покрытие', 'Keramik qoplama', 'Ceramic coating', '陶瓷镀晶',
    'Долговременная защита кузова', 'Kuzovni uzoq muddat himoyalash', 'Long-term body protection', '车身长效保护',
    [1200, 1500, 1900, 2300, 2300, 2000]),
];
