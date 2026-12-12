// intent-lang-vi.js - Vietnamese language pack for intent-engine.
// Data only. Covers both formal (anh/chị/em) and neutral (bạn) address.

export const pack = {
  code: 'vi',
  name: 'Tiếng Việt',
  seg: 'space',
  fold: true,

  fillers: [
    'ừm', 'ờ', 'à', 'nhé', 'nha', 'ạ', 'dạ nhé', 'làm ơn', 'giúp tôi', 'giúp mình',
    'vui lòng', 'có thể', 'nhỉ', 'đấy', 'chứ', 'đi mà', 'preppy',
    'um', 'uh', 'like', 'ok', 'okay',
  ],

  wake: [
    'preppy', 'prepi', 'prep pi', 'pờ rep pi', 'prep i', 'peppy', 'prep',
    'preppy ơi', 'pờ réppy',
  ],
  wakeStart: ['pretty'],

  negators: ['không', 'chẳng', 'chưa', 'đừng'],

  connectors: ['và'],
  articles: [],
  conjunctions: ['và', 'rồi', 'sau đó'],

  allWords: ['tất cả', 'toàn bộ', 'tất', 'hết', 'cả'],

  weights: {
    next: 3.0, prev: 3.0, first: 3.0, last: 3.0, goto: 3.0, repeat: 3.0, clarify: 3.2,
    ingredients: 3.0, ingredient_qty: 2.8, timer_start: 3.0, timer_stop: 3.0,
    timer_status: 3.2, temperature: 3.2, duration: 3.2, wait: 3.0, sleep: 3.0,
    quit: 3.0, thanks: 3.0, greet: 3.0, affirm: 2.8, deny: 2.8,
  },
  keywordWeights: {
    next: 1.5, prev: 1.5, repeat: 1.5, clarify: 1.5, ingredients: 1.7, ingredient_qty: 1.6,
    timer_start: 1.5, timer_stop: 1.5, timer_status: 1.5, temperature: 2.0, duration: 1.5,
    wait: 1.6, sleep: 1.6, quit: 1.6, thanks: 1.6, greet: 1.6, affirm: 1.6, deny: 1.6,
  },

  stepWords: ['bước', 'bước', 'bước thứ', 'giai đoạn', 'công đoạn'],
  stepHomophones: ['bướt', 'buốc'],
  gotoHomophones: { hay: 2, bôn: 4, bống: 4, tư: 4 },

  numbers: {
    không: 0, khong: 0, một: 1, mot: 1, mốt: 1, mot2: 1, hai: 2, ba: 3, bốn: 4, bon: 4,
    tư: 4, tu: 4, năm: 5, nam: 5, lăm: 5, lam: 5, sáu: 6, sau: 6, bảy: 7, bay: 7,
    tám: 8, tam: 8, chín: 9, chin: 9, mười: 10, muoi: 10, mươi: 10,
    'mười một': 11, 'mười hai': 12, 'mười ba': 13, 'mười bốn': 14, 'mười lăm': 15,
    'mười sáu': 16, 'mười bảy': 17, 'mười tám': 18, 'mười chín': 19,
    'hai mươi': 20, 'ba mươi': 30, 'bốn mươi': 40, 'năm mươi': 50, 'sáu mươi': 60,
    'bảy mươi': 70, 'tám mươi': 80, 'chín mươi': 90,
  },

  ordinals: {
    'thứ nhất': 1, 'thứ hai': 2, 'thứ ba': 3, 'thứ tư': 4, 'thứ năm': 5,
    'thứ sáu': 6, 'thứ bảy': 7, 'thứ tám': 8, 'thứ chín': 9, 'thứ mười': 10,
  },

  units: {
    hour: ['tiếng', 'giờ', 'tiếng đồng hồ'],
    min: ['phút'],
    sec: ['giây'],
  },

  fractions: {
    'nửa': 0.5, 'rưỡi': 0.5, 'một nửa': 0.5, 'phần tư': 0.25, 'một phần tư': 0.25,
  },

  // Single-syllable repaire only: a joined two-syllable key would also make the
  // engine rejoin the two real words ("lặp lại" -> "laplai").
  homophones: {
    bướt: 'bước', buốt: 'bước', buocs: 'bước', tiết: 'tiếp', phúc: 'phút', dây: 'giây',
    quays: 'quay', quayl: 'quay',
    nguyền: 'nguyên', liêu: 'liệu', tắc: 'tắt', đừg: 'dừng',
    dau: 'đầu', den: 'đến', dat: 'đặt', doc: 'đọc', di: 'đi',
  },

  phrases: {
    next: [
      'tiếp theo', 'bước tiếp theo', 'bước tiếp', 'đi tiếp', 'làm tiếp', 'tiếp tục',
      'sang bước tiếp', 'qua bước tiếp theo', 'bước sau', 'chuyển sang bước tiếp',
      'tiếp đi', 'đi tới bước tiếp', 'bước kế tiếp', 'tiếp theo đi', 'làm tiếp đi',
      ['tiếp', 2.0],
    ],
    prev: [
      'quay lại', 'trở lại', 'lùi lại', 'bước trước', 'bước trước đó', 'về bước trước',
      'quay lại bước trước', 'lùi một bước', 'trước đó', 'quay lại đi', 'về lại bước cũ',
      'trở về bước trước', 'lui lại', 'quay lại bước cũ',
    ],
    first: [
      'bước đầu tiên', 'bắt đầu lại', 'làm lại từ đầu', 'từ đầu', 'quay về đầu',
      'về bước đầu', 'khởi động lại', 'đầu tiên', 'quay lại từ đầu',
      'làm lại', 'bắt đầu từ đầu', 'về lại từ đầu', 'bước số một',
    ],
    last: [
      'bước cuối', 'bước cuối cùng', 'đến bước cuối', 'kết thúc', 'cuối cùng',
      'tới cuối', 'đi đến cuối', 'bước sau cùng', 'bước chót', 'đến cuối cùng',
      'qua bước cuối',
    ],
    goto: [
      'đến bước', 'tới bước', 'sang bước', 'chuyển đến bước', 'nhảy đến bước',
      'mở bước', 'đi đến bước', 'qua bước', 'tới bước số', 'chuyển tới bước',
      ['bước', 1.6], ['bước số', 2.6],
    ],
    repeat: [
      'lặp lại', 'nhắc lại', 'nói lại', 'đọc lại', 'lần nữa', 'một lần nữa',
      'nói lại đi', 'lặp lại đi', 'bạn nói gì', 'bạn vừa nói gì', 'đọc lại bước',
      'nhắc lại đi', 'nói lại lần nữa', 'đọc lại đi', ['nữa', 1.8],
    ],
    clarify: [
      'giải thích', 'giải thích đi', 'nghĩa là gì', 'làm thế nào', 'làm sao',
      'tôi không hiểu', 'không hiểu', 'nói đơn giản hơn', 'chi tiết hơn', 'rõ hơn',
      'hướng dẫn lại', 'giải thích bước này', 'nói rõ hơn', 'giải thích giúp tôi',
      'ý bạn là gì',
    ],
    ingredients: [
      'nguyên liệu', 'nguyên liệu gì', 'cần gì', 'cần những gì', 'cần nguyên liệu gì',
      'đọc nguyên liệu', 'danh sách nguyên liệu', 'đọc toàn bộ nguyên liệu',
      'tất cả nguyên liệu', 'có gì trong này', 'đọc danh sách', 'nguyên liệu cho bước này',
      'đọc nguyên liệu bước này', 'đọc hết nguyên liệu', 'cho tôi xem nguyên liệu',
      'cho xem nguyên liệu', 'xem danh sách nguyên liệu', 'cần gì cho bước này',
      'toàn bộ nguyên liệu', 'cho tôi toàn bộ nguyên liệu', 'đọc cho tôi nghe nguyên liệu',
    ],
    ingredient_qty: [
      'bao nhiêu', 'cần bao nhiêu', 'dùng bao nhiêu', 'bao nhiêu thì đủ',
      'số lượng bao nhiêu', 'bao nhiêu gam', 'bao nhiêu là đủ', 'cần mấy',
    ],
    timer_start: [
      'bắt đầu hẹn giờ', 'đặt hẹn giờ', 'bật hẹn giờ', 'mở hẹn giờ', 'hẹn giờ cho',
      'đặt đồng hồ', 'nhắc tôi sau', 'đếm ngược', 'hẹn giờ nấu', 'tạo hẹn giờ',
      'hẹn giờ giúp tôi', 'đặt hẹn giờ cho', ['hẹn giờ', 2.2],
    ],
    timer_stop: [
      'tắt hẹn giờ', 'dừng hẹn giờ', 'hủy hẹn giờ',
      'hủy tất cả hẹn giờ', 'dừng mọi hẹn giờ', 'tắt đồng hồ', 'dừng đồng hồ', 'kết thúc hẹn giờ',
      'tắt báo thức', 'hủy báo thức', 'tắt hết hẹn giờ', 'dừng lại hẹn giờ',
      ['dừng lại', 1.8],
    ],
    timer_status: [
      'còn bao nhiêu thời gian', 'còn bao lâu', 'thời gian còn lại', 'còn mấy phút',
      'hẹn giờ còn bao lâu', 'đồng hồ còn bao lâu', 'còn lại bao nhiêu',
      'kiểm tra hẹn giờ', 'còn bao nhiêu phút', 'hẹn giờ còn mấy phút',
      'thời gian còn lại bao nhiêu',
    ],
    temperature: [
      'nhiệt độ', 'nhiệt độ bao nhiêu', 'lò bao nhiêu độ', 'mấy độ',
      'đặt lò bao nhiêu độ', 'nhiệt độ lò', 'nóng bao nhiêu', 'chế độ nào',
      'để lò ở nhiệt độ nào', 'bao nhiêu độ', 'nhiệt độ bao nhiêu độ',
    ],
    duration: [
      'mất bao lâu', 'bao lâu thì xong', 'thời gian nấu', 'nấu bao lâu',
      'tổng thời gian', 'bước này mất bao lâu', 'nướng bao lâu', 'làm trong bao lâu',
      'mất mấy phút', 'bước này nấu bao lâu', 'cần bao nhiêu thời gian',
    ],
    wait: [
      'khoan', 'chờ', 'chờ chút', 'đợi', 'đợi chút', 'từ từ', 'khoan đã',
      'chưa tiếp', 'đừng đi tiếp', 'giữ nguyên', 'chờ một chút',
      'đợi một chút', ['chưa', 2.2], ['từ', 2.4], 'từ từ nào',
    ],
    sleep: [
      'ngừng nghe', 'đi ngủ', 'tắt mic', 'tắt micro', 'im lặng', 'yên lặng',
      'đừng nói', 'chế độ ngủ', 'ngủ đi', 'tắt tiếng', 'im đi', 'ngừng nghe tôi',
    ],
    quit: [
      'ngừng nấu', 'kết thúc nấu', 'thoát', 'tôi nấu xong rồi', 'nấu xong', 'xong rồi',
      'dừng công thức', 'đóng công thức', 'tôi xong rồi', 'kết thúc công thức',
      'thoát công thức', 'ngừng công thức', ['tắt', 1.7],
    ],
    thanks: [
      'cảm ơn', 'cảm ơn nhiều', 'cám ơn', 'cảm ơn bạn', 'cảm ơn nhé', 'cảm ơn em',
      'cảm ơn anh', 'cảm ơn chị', 'đội ơn', 'cảm tạ', 'cảm ơn rất nhiều',
    ],
    greet: [
      'xin chào', 'chào bạn', 'chào buổi sáng', 'chào buổi tối',
      'chào buổi chiều', 'alo', 'chào nhé', 'chào preppy', 'xin chào preppy',
      'chào buổi trưa',
    ],
    affirm: [
      'vâng', 'dạ', 'đúng', 'đúng rồi', 'ừ', 'tất nhiên', 'chính xác', 'đồng ý',
      'phải rồi', 'được', 'đúng vậy', 'chuẩn rồi',
    ],
    deny: [
      'không', 'không phải', 'sai rồi', 'không đúng', 'không cần', 'chẳng',
      'không muốn', 'thôi không', 'không đâu', 'không đúng rồi', 'sai bét',
      ['đừng', 2.4],
    ],
  },

  keywords: {
    next: [['tiếp', 1.5], ['tục', 1.2], ['sau', 1.2]],
    prev: [['lại', 1.2], ['trước', 1.4]],
    repeat: [['lặp', 1.5], ['nhắc', 1.4], ['nữa', 1.3]],
    clarify: [['giải', 1.4], ['thích', 1.2]],
    ingredients: [['nguyên', 1.6], ['liệu', 1.5]],
    ingredient_qty: [['nhiêu', 1.3], ['lượng', 1.3]],
    timer_start: [['hẹn', 1.4], ['giờ', 1.2]],
    timer_stop: [['hủy', 1.4], ['tắt', 1.2]],
    timer_status: [['còn', 1.5]],
    temperature: [['nhiệt', 1.8], ['độ', 1.4]],
    duration: [['lâu', 1.4]],
    wait: [['chờ', 1.5], ['đợi', 1.5], ['khoan', 1.6]],
    sleep: [['im', 1.3], ['ngủ', 1.5]],
    quit: [['thoát', 1.5], ['xong', 1.2]],
    thanks: [['cảm', 1.6], ['ơn', 1.4]],
    greet: [['chào', 1.6]],
    affirm: [['vâng', 1.5], ['đúng', 1.5]],
    deny: [['không', 1.4], ['sai', 1.3]],
  },

  wordExtras: [
    'của', 'cho', 'với', 'thì', 'là', 'có', 'và', 'ở', 'trong', 'ra', 'vào',
    'lên', 'xuống', 'đi', 'đến', 'tới', 'qua', 'sang', 'lại', 'một', 'cái',
    'này', 'đó', 'kia', 'tôi', 'bạn', 'em', 'anh', 'chị', 'mình', 'ơi', 'nhé',
    'được', 'cần', 'dùng', 'muốn', 'biết', 'nói', 'đọc', 'đặt', 'bắt', 'đầu',
    'tắt', 'mở', 'dừng', 'hủy', 'kiểm', 'tra', 'bao', 'nhiêu', 'lâu', 'mấy',
    'độ', 'phút', 'giây', 'tiếng', 'giờ', 'bước', 'nấu', 'nướng', 'xong',
    'tất', 'cả', 'toàn', 'bộ', 'số', 'thứ', 'lần', 'đồng', 'hồ', 'báo', 'thức',
  ],

  protectedWords: ['không', 'chưa', 'đừng', 'bước', 'một', 'hai', 'ba'],
};

export default pack;
