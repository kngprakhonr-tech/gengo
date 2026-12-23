import { SignSystem, UiLanguage } from '../types/sign';

export interface UiCopy {
  nav: {
    learn: string;
    practice: string;
    dictionary: string;
    profile: string;
    skipToMain: string;
    primaryNavLabel: string;
  };
  systems: {
    thslShort: string;
    islShort: string;
    thslFull: string;
    islFull: string;
    switchGroupLabel: string;
    islReviewNote: string;
    draftShelfToggle: string;
    draftShelfActiveBanner: string;
    returnToThsl: string;
  };
  common: {
    close: string;
    back: string;
    cancel: string;
    retry: string;
    save: string;
    saved: string;
    replay: string;
    play: string;
    pause: string;
    slowSpeed: string;
    normalSpeed: string;
    storageWarning: string;
    speak: string;
    stopSpeak: string;
    speechUnavailable: string;
    sourceLabel: string;
    handshape: string;
    location: string;
    movement: string;
    orientation: string;
    expression: string;
    gemsUnit: string;
    clipEnded: string;
    clipLoading: string;
  };
  learn: {
    heroPrompt: string;
    goalLabel: (doneMins: number, targetMins: number) => string;
    continueLesson: (title: string) => string;
    startLesson: (title: string) => string;
    reviewDue: (count: number) => string;
    savedQuickLink: string;
    viewAllLessons: string;
    viewMapMode: string;
    scenariosTitle: string;
    scenariosDesc: string;
    scenarioTurnNote: string;
    lockedReason: (prevTitle: string) => string;
    checkAnswer: string;
    nextStep: string;
    watchSlowAgain: string;
    tryAgain: string;
    practiceInMirror: string;
    finishLesson: string;
    selfReviewTitle: string;
    selfReviewDesc: string;
    showGuide: string;
    hideGuide: string;
    unsureAction: string;
    revealHintAction: string;
    deferAction: string;
    deferMediaFailedAction: string;
    queueRetryAction: string;
    retryLoopLabel: (round: number, max: number) => string;
    independentLabel: string;
    assistedLabel: string;
    observedLabel: string;
    deferredLabel: string;
    previewOnlyNotice: string;
    tryClipLesson: (title: string) => string;
    level1PreviewShelfTitle: string;
    level1PreviewShelfDesc: string;
    dueRationaleAssisted: string;
    dueRationaleRecall: string;
    dueEstimate: (mins: number) => string;
    resumeUnresolvedLabel: (title: string) => string;
  };
  practice: {
    title: string;
    mirrorSubtitle: string;
    openMirror: string;
    practiceWithoutCamera: string;
    stopCamera: string;
    flipCamera: string;
    mirrorToggleOn: string;
    mirrorToggleOff: string;
    cameraRequesting: string;
    cameraDenied: string;
    cameraDeniedHint: string;
    cameraMissing: string;
    cameraBusy: string;
    cameraUnsupported: string;
    liveStatus: string;
    manualTitle: string;
    manualHint: string;
    manualPlaceholder: string;
    addWord: string;
    undo: string;
    clear: string;
    playVoice: string;
    selfPracticed: string;
    selfPracticedLogged: string;
    openDictionary: string;
    practiceAgain: string;
    showDetails: string;
    hideDetails: string;
    modelTab: string;
    mirrorTab: string;
  };
  dictionary: {
    searchPlaceholder: string;
    searchLabel: string;
    clearSearch: string;
    scrollCategoriesLeft: string;
    scrollCategoriesRight: string;
    spellerToggle: string;
    spellerPlaceholder: string;
    spellerDisclaimer: string;
    spellerLimitNote: (limit: number) => string;
    spellerTruncated: (limit: number, total: number) => string;
    spellerUnsupported: (ch: string) => string;
    spellerUnsupportedList: (chars: string) => string;
    scopeAll: string;
    scopeSaved: string;
    scopeRecent: string;
    videoOnlyOn: (count: number) => string;
    videoOnlyAll: (total: number) => string;
    videoFilterOn: (withClip: number, scopeTotal: number) => string;
    videoFilterAll: (scopeTotal: number) => string;
    hiddenExactVideoNotice: (word: string) => string;
    hiddenManyVideoNotice: (count: number, scopeLabel?: string) => string;
    includeTextOnlyKeepQuery: string;
    hiddenByCategoryNotice: (count: number) => string;
    showAllCategoriesKeepQuery: string;
    showAllCategoriesIncludeText: string;
    noClipBadge: string;
    noSystemVideo: string;
    emptyMatches: string;
    emptyMatchesQuery: (query: string) => string;
    emptySaved: string;
    emptyRecent: string;
    browseAllSigns: string;
    clearFilters: string;
    compareSystems: string;
    compareBlockedNote: string;
    openDraftNote: string;
    closeDraftNote: string;
    saveWord: string;
    savedWord: string;
    practiceThisSign: string;
    selectPrompt: string;
  };
  profile: {
    pondTitle: string;
    wardrobeBtn: string;
    dailyGoalTitle: string;
    feedKero: string;
    waterBlossom: string;
    fedMessage: string;
    wateredMessage: string;
    quickLinksTitle: string;
    dailySectionTitle: string;
    milestonesSectionTitle: string;
    verifiedStreakLabel: string;
    bestStreakLabel: string;
    legacyStreakNote: (legacy: number) => string;
    welcomeGrantNote: string;
    localProfileAction: string;
    signInAction: string;
    settingsBtn: string;
  };
}

const TH_COPY: UiCopy = {
  nav: {
    learn: 'เรียน',
    practice: 'ฝึก',
    dictionary: 'ค้นคำ',
    profile: 'ฉัน',
    skipToMain: 'ข้ามไปยังเนื้อหาหลัก',
    primaryNavLabel: 'เมนูหลัก',
  },
  systems: {
    thslShort: 'ไทย',
    islShort: 'บันทึกร่าง',
    thslFull: 'ภาษามือไทย (ThSL)',
    islFull: 'ชุดคำอธิบายร่าง (รอตรวจทาน)',
    switchGroupLabel: 'เลือกระบบภาษามือที่ฝึก',
    islReviewNote: 'ชุดคำอธิบายร่างนี้ยังไม่ผ่านการตรวจทานว่าเป็น International Sign หรือ ASL ใช้สำหรับดูประกอบเท่านั้น',
    draftShelfToggle: 'ดูคลังบันทึกร่าง (รอตรวจทาน · ไม่นับคะแนน)',
    draftShelfActiveBanner: 'กำลังเปิดดูคลังบันทึกร่างรอตรวจทาน — ไม่ใช่ระบบภาษามือที่รับรองแล้ว และไม่นำความคืบหน้าหรือคะแนนมารวมกับภาษามือไทย',
    returnToThsl: 'กลับไปเรียนภาษามือไทย (ThSL)',
  },
  common: {
    close: 'ปิด',
    back: 'ย้อนกลับ',
    cancel: 'ยกเลิก',
    retry: 'ลองอีกครั้ง',
    save: 'บันทึก',
    saved: 'บันทึกแล้ว',
    replay: 'เล่นอีกครั้ง',
    play: 'เล่น',
    pause: 'พัก',
    slowSpeed: '0.5× ช้า',
    normalSpeed: '1× ปกติ',
    storageWarning: 'บันทึกบนเครื่องไม่ได้ ระบบเก็บข้อมูลชั่วคราวระหว่างเปิดใช้งานหน้านี้เท่านั้น',
    speak: 'ฟังเสียงคำ',
    stopSpeak: 'หยุดเสียง',
    speechUnavailable: 'เบราว์เซอร์นี้ไม่รองรับเสียงสังเคราะห์ ดูข้อความด้านล่างแทนได้',
    sourceLabel: 'แหล่งอ้างอิง',
    handshape: 'รูปมือ',
    location: 'ตำแหน่ง',
    movement: 'การเคลื่อนไหว',
    orientation: 'ทิศทางฝ่ามือ',
    expression: 'สีหน้า',
    gemsUnit: 'อัญมณี',
    clipEnded: 'จบคลิปแล้ว',
    clipLoading: 'กำลังโหลดคลิป…',
  },
  learn: {
    heroPrompt: 'วันนี้อยากฝึกคำไหน',
    goalLabel: (doneMins, targetMins) => `เป้าหมาย ${doneMins}/${targetMins} นาที`,
    continueLesson: (title) => `เรียนต่อ · ${title}`,
    startLesson: (title) => `เริ่มเรียน · ${title}`,
    reviewDue: (count) => `ทบทวน ${count} คำ`,
    savedQuickLink: 'เปิดคำที่บันทึกไว้',
    viewAllLessons: 'ดูทุกบท',
    viewMapMode: 'แผนที่สระบัว',
    scenariosTitle: 'ฝึกเป็นลำดับสถานการณ์',
    scenariosDesc: 'ฝึกทีละคำตามลำดับ ไม่ใช่การแปลไวยากรณ์อัตโนมัติ',
    scenarioTurnNote: 'ฝึกแยกทีละท่าตามจังหวะสื่อสารจริง',
    lockedReason: (prevTitle) => `แนะนำให้จบ "${prevTitle}" ก่อน หรือกดเข้าดูได้เมื่อพร้อม`,
    checkAnswer: 'ตรวจคำตอบ',
    nextStep: 'ไปต่อ',
    watchSlowAgain: 'ดูอีกครั้งแบบช้า',
    tryAgain: 'ลองอีกครั้ง',
    practiceInMirror: 'ฝึกในกระจก',
    finishLesson: 'จบบทเรียน',
    selfReviewTitle: 'ทบทวนด้วยตนเอง',
    selfReviewDesc: 'มีตัวเลือกไม่พอสำหรับแบบทดสอบ จึงแสดงเป็นโหมดสังเกตท่าโดยไม่นับคะแนน',
    showGuide: 'ดูคำอธิบายท่า',
    hideGuide: 'ซ่อนคำอธิบาย',
    unsureAction: 'ยังไม่แน่ใจ',
    revealHintAction: 'ดูคำใบ้เฉลย (นับเป็นใช้ตัวช่วย)',
    deferAction: 'พักไว้ทบทวนภายหลัง',
    deferMediaFailedAction: 'ดูคำอธิบายแบบไม่นับคะแนนและไปต่อ',
    queueRetryAction: 'เก็บไว้ลองอีกครั้งท้ายรอบ',
    retryLoopLabel: (round, max) => `รอบลองอีกครั้ง ${round}/${max}`,
    independentLabel: 'จำได้ด้วยตนเอง',
    assistedLabel: 'ใช้ตัวช่วย',
    observedLabel: 'สังเกตท่าแล้ว',
    deferredLabel: 'ยังไม่ประเมิน',
    previewOnlyNotice: 'บทเรียนนี้ยังอยู่ในช่วงดูประกอบ (ยังไม่มีคลิปที่ผ่านการตรวจทานสำหรับให้คะแนน) จึงบันทึกเฉพาะการเข้าดูโดยไม่ให้คะแนนความเชี่ยวชาญ',
    tryClipLesson: (title) => `ลองบทที่มีคลิปสาธิต: ${title}`,
    level1PreviewShelfTitle: 'คำอธิบายเพิ่มเติมที่ยังไม่มีคลิป (รอตรวจทาน)',
    level1PreviewShelfDesc: 'ย้ายออกมาจากบท 1.2 เพื่อให้บทเริ่มต้นมีคลิปสาธิตครบทุกคำ ยังกดเปิดดูรายละเอียดได้ตามปกติโดยไม่นับคะแนน',
    dueRationaleAssisted: 'ก่อนหน้านี้มีคำที่ใช้ตัวช่วยไว้ อยากลองดูอีกครั้งไหม',
    dueRationaleRecall: 'ถึงรอบทบทวนคำที่เคยฝึกไว้แล้ว',
    dueEstimate: (mins) => `ใช้เวลาประมาณ ${mins} นาที · ข้ามได้ทุกเมื่อ`,
    resumeUnresolvedLabel: (title) => `ค้างแบบฝึกหัดอยู่ที่: ${title}`,
  },
  practice: {
    title: 'ฝึกท่าทาง',
    mirrorSubtitle: 'ใช้กล้องเป็นกระจกฝึกท่า ภาพอยู่บนเครื่องนี้เท่านั้น ไม่ส่งภาพและไม่มีระบบทายคำ',
    openMirror: 'เปิดกล้องเป็นกระจก',
    practiceWithoutCamera: 'ฝึกโดยไม่เปิดกล้อง',
    stopCamera: 'ปิดกล้อง',
    flipCamera: 'กลับกล้อง',
    mirrorToggleOn: 'กระจก เปิด',
    mirrorToggleOff: 'กระจก ปิด',
    cameraRequesting: 'กำลังขอสิทธิ์เปิดกล้องบนอุปกรณ์นี้',
    cameraDenied: 'ยังไม่ได้อนุญาตกล้อง',
    cameraDeniedHint: 'อ่านคำอธิบายท่าแล้วฝึกเองได้ เมื่อฝึกเสร็จให้กด “ฝึกแล้ว”',
    cameraMissing: 'ไม่พบกล้องบนอุปกรณ์นี้',
    cameraBusy: 'กล้องกำลังถูกใช้งานโดยแอปหรือแท็บอื่น',
    cameraUnsupported: 'เบราว์เซอร์นี้ไม่รองรับการเปิดกล้องผ่านเว็บ',
    liveStatus: 'กล้องกระจกกำลังเปิดอยู่บนเครื่อง',
    manualTitle: 'เลือกคำเอง',
    manualHint: 'เลือกคำหรือพิมพ์ข้อความเพื่อฝึกสื่อสารด้วยตนเอง (ไม่ตัดคำอัตโนมัติ)',
    manualPlaceholder: 'พิมพ์คำหรือประโยคที่ต้องการแสดง…',
    addWord: 'เพิ่มข้อความ',
    undo: 'ย้อนคำล่าสุด',
    clear: 'ล้างทั้งหมด',
    playVoice: 'อ่านออกเสียง',
    selfPracticed: 'ฝึกแล้ว',
    selfPracticedLogged: 'บันทึกการฝึกคำนี้แล้ว',
    openDictionary: 'ดูในพจนานุกรม',
    practiceAgain: 'ฝึกอีกครั้ง',
    showDetails: 'ดูคำอธิบาย',
    hideDetails: 'ซ่อนคำอธิบาย',
    modelTab: 'ท่าตัวอย่าง',
    mirrorTab: 'กระจกฝึกท่า',
  },
  dictionary: {
    searchPlaceholder: 'ค้นหาคำไทย อังกฤษ หรือคำอ่าน…',
    searchLabel: 'ค้นหาคำศัพท์ภาษามือ',
    clearSearch: 'ล้างคำค้นหา',
    scrollCategoriesLeft: 'เลื่อนหมวดหมู่ไปทางซ้าย',
    scrollCategoriesRight: 'เลื่อนหมวดหมู่ไปทางขวา',
    spellerToggle: 'แยกตัวอักษร',
    spellerPlaceholder: 'พิมพ์ชื่อเพื่อแยกตัวอักษรทีละกลุ่ม เช่น มินท์ หรือ KERO…',
    spellerDisclaimer: 'แสดงการแยกตัวอักษรเพื่อช่วยอ่านลำดับเท่านั้น ไม่ใช่บทเรียนสะกดนิ้ว แผนผังรูปนิ้วยังรอการตรวจทานจากผู้เชี่ยวชาญภาษามือไทย',
    spellerLimitNote: (limit) => `รองรับสูงสุด ${limit} กลุ่มตัวอักษรต่อครั้ง`,
    spellerTruncated: (limit, total) => `แสดง ${limit} จาก ${total} กลุ่มตัวอักษรแรก (เกินขีดจำกัดต่อครั้ง)`,
    spellerUnsupported: (ch) => `อักขระ "${ch}" ยังไม่รองรับในตัวแยกตัวอักษรนี้`,
    spellerUnsupportedList: (chars) => `อักขระที่ยังไม่รองรับ: ${chars}`,
    scopeAll: 'ทั้งหมด',
    scopeSaved: 'บันทึกไว้',
    scopeRecent: 'ฝึกเมื่อเร็วๆ นี้',
    videoOnlyOn: (count) => `เฉพาะที่มีคลิป (${count})`,
    videoOnlyAll: (total) => `ดูทั้งหมด (${total})`,
    videoFilterOn: (withClip, scopeTotal) => `เฉพาะที่มีคลิป (${withClip}/${scopeTotal})`,
    videoFilterAll: (scopeTotal) => `รวมคำอธิบายทั้งหมด (${scopeTotal})`,
    hiddenExactVideoNotice: (word) => `พบคำว่า ${word} ในรายการที่ยังไม่มีคลิป`,
    hiddenManyVideoNotice: (count, scopeLabel) =>
      scopeLabel
        ? `พบ ${count} คำใน${scopeLabel}ที่ยังไม่มีคลิป`
        : `พบ ${count} คำในรายการที่ยังไม่มีคลิป`,
    includeTextOnlyKeepQuery: 'แสดงรายการที่ยังไม่มีคลิปด้วย',
    hiddenByCategoryNotice: (count) => `พบ ${count} คำในหมวดหมู่อื่น`,
    showAllCategoriesKeepQuery: 'ดูในทุกหมวดหมู่',
    showAllCategoriesIncludeText: 'ดูในทุกหมวดหมู่ (รวมคำที่ยังไม่มีคลิป)',
    noClipBadge: 'ยังไม่มีคลิป · คำอธิบายท่า',
    noSystemVideo: 'ชุดนี้ยังไม่มีคลิป ใช้คำอธิบายท่าแทน',
    emptyMatches: 'ไม่พบคำที่ตรงกับตัวกรองนี้',
    emptyMatchesQuery: (query) => `ไม่พบคำที่ตรงกับ “${query}”`,
    emptySaved: 'ยังไม่มีคำที่บันทึกไว้ แตะปุ่มบันทึก (ไอคอนคั่นหน้า) ในหน้ารายละเอียดคำเพื่อเก็บไว้ทบทวน',
    emptyRecent: 'ยังไม่มีประวัติฝึกเมื่อเร็วๆ นี้',
    browseAllSigns: 'ดูคำศัพท์ทั้งหมด',
    clearFilters: 'ล้างตัวกรอง',
    compareSystems: 'เทียบระบบภาษามือ',
    compareBlockedNote: 'การเทียบแบบคู่ขนานเปิดเฉพาะเมื่อทั้งสองระบบผ่านการตรวจทานและมีคลิปยืนยันภาษาชัดเจนแล้ว',
    openDraftNote: 'ดูบันทึกร่างรอตรวจทาน',
    closeDraftNote: 'ปิดบันทึกร่าง',
    saveWord: 'บันทึกคำนี้',
    savedWord: 'บันทึกแล้ว',
    practiceThisSign: 'ฝึกท่านี้ในกระจก',
    selectPrompt: 'เลือกคำศัพท์ด้านซ้ายเพื่อดูคลิปและคำอธิบายท่าทาง',
  },
  profile: {
    pondTitle: 'สระบัวของเคโระ',
    wardrobeBtn: 'ตู้เสื้อผ้าเคโระ',
    dailyGoalTitle: 'เป้าหมายเวลาฝึกวันนี้',
    feedKero: 'ป้อนขนมเคโระ',
    waterBlossom: 'รดน้ำดอกบัว',
    fedMessage: 'เคโระกินขนมใบเตยอย่างมีความสุข',
    wateredMessage: 'ผิวน้ำกระเพื่อมเบาๆ ดอกบัวดูสดชื่นขึ้น',
    quickLinksTitle: 'ทางลัดการฝึกของฉัน',
    dailySectionTitle: 'กิจกรรมวันนี้',
    milestonesSectionTitle: 'เป้าหมายสะสมครั้งเดียว',
    verifiedStreakLabel: 'วันต่อเนื่องที่บันทึกจริง',
    bestStreakLabel: 'สถิติต่อเนื่องสูงสุด',
    legacyStreakNote: (legacy) => `ค่าเริ่มต้นเดิมบนเครื่องเคยบันทึกไว้ ${legacy} วัน`,
    welcomeGrantNote: 'รวมแต้มต้อนรับเริ่มต้น 40 XP และ 50 อัญมณี',
    localProfileAction: 'แก้ชื่อบนเครื่อง',
    signInAction: 'เข้าสู่ระบบ / บัญชี',
    settingsBtn: 'ตั้งค่า',
  },
};

const EN_COPY: UiCopy = {
  nav: {
    learn: 'Learn',
    practice: 'Practice',
    dictionary: 'Dictionary',
    profile: 'Profile',
    skipToMain: 'Skip to main content',
    primaryNavLabel: 'Primary navigation',
  },
  systems: {
    thslShort: 'ThSL',
    islShort: 'Draft',
    thslFull: 'Thai Sign Language (ThSL)',
    islFull: 'Draft sign notes (pending review)',
    switchGroupLabel: 'Choose sign system to study',
    islReviewNote: 'These draft notes have not been verified as International Sign or ASL. Reference only.',
    draftShelfToggle: 'Browse pending draft notes (unscored)',
    draftShelfActiveBanner: 'Viewing pending draft reference notes — not an approved sign language track, and no progress or scores are shared with ThSL.',
    returnToThsl: 'Return to Thai Sign Language (ThSL)',
  },
  common: {
    close: 'Close',
    back: 'Back',
    cancel: 'Cancel',
    retry: 'Retry',
    save: 'Save',
    saved: 'Saved',
    replay: 'Replay',
    play: 'Play',
    pause: 'Pause',
    slowSpeed: '0.5× Slow',
    normalSpeed: '1× Normal',
    storageWarning: 'Unable to save to device storage. Progress stays in memory for this session.',
    speak: 'Speak word',
    stopSpeak: 'Stop voice',
    speechUnavailable: 'Speech synthesis is unavailable in this browser. Written text remains visible.',
    sourceLabel: 'Source',
    handshape: 'Handshape',
    location: 'Location',
    movement: 'Movement',
    orientation: 'Palm orientation',
    expression: 'Expression',
    gemsUnit: 'gems',
    clipEnded: 'Clip ended',
    clipLoading: 'Loading clip…',
  },
  learn: {
    heroPrompt: 'Which sign would you like to practice today?',
    goalLabel: (doneMins, targetMins) => `Goal ${doneMins}/${targetMins} min`,
    continueLesson: (title) => `Continue · ${title}`,
    startLesson: (title) => `Start · ${title}`,
    reviewDue: (count) => `Review ${count} due`,
    savedQuickLink: 'Open saved signs',
    viewAllLessons: 'All lessons',
    viewMapMode: 'Pond map',
    scenariosTitle: 'Scenario sequences',
    scenariosDesc: 'Practice one sign per turn without concatenating glosses.',
    scenarioTurnNote: 'Each turn focuses on one clear sign at a time.',
    lockedReason: (prevTitle) => `Recommended after "${prevTitle}", or open directly whenever ready.`,
    checkAnswer: 'Check answer',
    nextStep: 'Continue',
    watchSlowAgain: 'Watch again slowly',
    tryAgain: 'Try again',
    practiceInMirror: 'Practice in mirror',
    finishLesson: 'Finish lesson',
    selfReviewTitle: 'Self-review',
    selfReviewDesc: 'Too few unique options for a scored quiz, so this sign opens as self-review.',
    showGuide: 'Show guidance',
    hideGuide: 'Hide guidance',
    unsureAction: 'Not sure yet',
    revealHintAction: 'Show answer hint (counts as assisted)',
    deferAction: 'Save for later',
    deferMediaFailedAction: 'View text notes unscored & continue',
    queueRetryAction: 'Try again at end of round',
    retryLoopLabel: (round, max) => `Retry round ${round}/${max}`,
    independentLabel: 'Independent',
    assistedLabel: 'Assisted',
    observedLabel: 'Observed',
    deferredLabel: 'Deferred',
    previewOnlyNotice: 'This lesson is currently a transparent preview (no reviewed clips cleared for scored assessment yet). Opening it records exposure only.',
    tryClipLesson: (title) => `Try clip-backed lesson: ${title}`,
    level1PreviewShelfTitle: 'Additional text-only notes (pending review)',
    level1PreviewShelfDesc: 'Kept reachable beside Lesson 1.2 so the starter path stays clip-backed. Reference only, unscored.',
    dueRationaleAssisted: 'You tried a sign with assistance earlier. Want to watch it again?',
    dueRationaleRecall: 'A previously practiced sign is ready for a quick check.',
    dueEstimate: (mins) => `About ${mins} min · skip anytime`,
    resumeUnresolvedLabel: (title) => `Unresolved check in: ${title}`,
  },
  practice: {
    title: 'Practice stage',
    mirrorSubtitle: 'Local mirror only. Video stays on this device with no upload or sign prediction.',
    openMirror: 'Turn on mirror camera',
    practiceWithoutCamera: 'Practice without camera',
    stopCamera: 'Stop camera',
    flipCamera: 'Flip camera',
    mirrorToggleOn: 'Mirror on',
    mirrorToggleOff: 'Mirror off',
    cameraRequesting: 'Requesting local camera access',
    cameraDenied: 'Camera permission denied',
    cameraDeniedHint: 'Use the written guide and log your practice without a camera.',
    cameraMissing: 'No camera found on this device',
    cameraBusy: 'Camera is currently in use by another app or tab',
    cameraUnsupported: 'Camera access is not supported in this browser',
    liveStatus: 'Local mirror camera is active',
    manualTitle: 'Choose words manually',
    manualHint: 'Tap chips or type your own phrase without silent truncation.',
    manualPlaceholder: 'Type a phrase to display or speak…',
    addWord: 'Add text',
    undo: 'Undo last',
    clear: 'Clear all',
    playVoice: 'Play voice',
    selfPracticed: 'Practiced',
    selfPracticedLogged: 'Self-practice recorded for this sign',
    openDictionary: 'Open in dictionary',
    practiceAgain: 'Practice again',
    showDetails: 'Show guidance',
    hideDetails: 'Hide guidance',
    modelTab: 'Model clip',
    mirrorTab: 'Mirror view',
  },
  dictionary: {
    searchPlaceholder: 'Search Thai, English, or phonetics…',
    searchLabel: 'Search sign dictionary',
    clearSearch: 'Clear search',
    scrollCategoriesLeft: 'Scroll categories left',
    scrollCategoriesRight: 'Scroll categories right',
    spellerToggle: 'Letter breakdown',
    spellerPlaceholder: 'Type text to split into character groups, e.g. Mint or KERO…',
    spellerDisclaimer: 'Splits characters for sequence reading only. Not a fingerspelling lesson; handshape diagrams await Thai Deaf signer review.',
    spellerLimitNote: (limit) => `Up to ${limit} character groups per preview`,
    spellerTruncated: (limit, total) => `Showing first ${limit} of ${total} character groups (limit reached)`,
    spellerUnsupported: (ch) => `Character "${ch}" is not supported yet`,
    spellerUnsupportedList: (chars) => `Unsupported characters: ${chars}`,
    scopeAll: 'All',
    scopeSaved: 'Saved',
    scopeRecent: 'Recent',
    videoOnlyOn: (count) => `With clips (${count})`,
    videoOnlyAll: (total) => `Show all (${total})`,
    videoFilterOn: (withClip, scopeTotal) => `Clips only (${withClip}/${scopeTotal})`,
    videoFilterAll: (scopeTotal) => `All formats (${scopeTotal})`,
    hiddenExactVideoNotice: (word) => `Found "${word}" in text-only entries (no clip yet)`,
    hiddenManyVideoNotice: (count, scopeLabel) =>
      scopeLabel
        ? `Found ${count} text-only match(es) in ${scopeLabel}`
        : `Found ${count} match(es) in text-only entries (no clip yet)`,
    includeTextOnlyKeepQuery: 'Show text-only results too',
    hiddenByCategoryNotice: (count) => `Found ${count} match(es) in other categories`,
    showAllCategoriesKeepQuery: 'Search all categories',
    showAllCategoriesIncludeText: 'Search all categories (including text-only)',
    noClipBadge: 'No clip yet · Text guide',
    noSystemVideo: 'No clips in this collection yet. Written guides are available.',
    emptyMatches: 'No signs match these filters',
    emptyMatchesQuery: (query) => `No signs match “${query}”`,
    emptySaved: 'No saved signs yet. Tap the Save bookmark button on any sign detail to keep it here.',
    emptyRecent: 'No recently practiced signs yet',
    browseAllSigns: 'Browse all signs',
    clearFilters: 'Clear filters',
    compareSystems: 'Compare systems',
    compareBlockedNote: 'Comparison is only enabled when both counterparts are reviewed, cleared, and video-backed.',
    openDraftNote: 'View pending draft note',
    closeDraftNote: 'Hide draft note',
    saveWord: 'Save sign',
    savedWord: 'Saved',
    practiceThisSign: 'Practice in mirror',
    selectPrompt: 'Select a sign from the list to view its media and guidance.',
  },
  profile: {
    pondTitle: "Kero's Pond",
    wardrobeBtn: 'Wardrobe',
    dailyGoalTitle: "Today's active study goal",
    feedKero: 'Give snack',
    waterBlossom: 'Water pond',
    fedMessage: 'Kero happily munched a leaf snack.',
    wateredMessage: 'Soft ripples spread across the pond.',
    quickLinksTitle: 'Quick shortcuts',
    dailySectionTitle: 'Today',
    milestonesSectionTitle: 'One-time milestones',
    verifiedStreakLabel: 'Verified study streak',
    bestStreakLabel: 'Best verified streak',
    legacyStreakNote: (legacy) => `Previous unverified local record was ${legacy} day(s).`,
    welcomeGrantNote: 'Includes initial welcome balance (40 XP, 50 gems).',
    localProfileAction: 'Edit local profile',
    signInAction: 'Sign in / Account',
    settingsBtn: 'Settings',
  },
};

export function getUiCopy(lang: UiLanguage): UiCopy {
  return lang === 'en' ? EN_COPY : TH_COPY;
}

export function getSignSystemLabel(system: SignSystem, lang: UiLanguage): string {
  const copy = getUiCopy(lang);
  return system === 'thsl' ? copy.systems.thslFull : copy.systems.islFull;
}
