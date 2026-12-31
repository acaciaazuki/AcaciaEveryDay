import type { PolicyDoc } from './policy'

export const ko: PolicyDoc = {
  title: '개인정보 처리방침',
  eyebrow: '당신의 데이터는 당신 곁에 머뭅니다',
  dates: { effective: '시행일: ', updated: '최종 수정일: ' },
  toc: '목차',
  summaryTitle: '핵심 요약',
  summary: [
    '회원가입 없이 모든 기능을 사용할 수 있습니다. 데이터는 기본적으로 이 기기의 브라우저(IndexedDB)에만 저장됩니다.',
    'Google 클라우드 동기화를 켜면 데이터는 본인의 Google Drive 앱 전용 폴더에만 저장됩니다. 당사는 데이터를 보관하는 서버나 데이터베이스를 운영하지 않으며 내용을 볼 수도 없습니다.',
    '위치 정보는 「분실 방지 알림」의 도착·출발 감지와 「즐겨찾는 장소」의 거리순 정렬 계산에만 기기 내에서 사용되며, 당사나 제3자에게 전송되지 않습니다.',
    '광고, 분석 도구, 추적기를 일절 사용하지 않으며 데이터를 판매하거나 공유하지 않습니다.',
    '언제든지 설정에서 JSON·CSV·캘린더(.ics) 내보내기, 자동 백업 복원 또는 기기·클라우드 전체 데이터 삭제를 수행할 수 있습니다.',
  ],
  sections: [
    {
      id: 'scope',
      heading: '1. 적용 범위',
      blocks: [
        '본 개인정보 처리방침은 ACACIA Everyday(이하 「본 서비스」 또는 「ACACIA」)의 개발·운영자(이하 「당사」)가 서비스 이용 시 데이터를 처리하는 방식을 설명합니다. 웹 버전(https://acaciaeveryday.pages.dev) 및 향후 출시될 iOS 앱에 적용됩니다.',
        '당사는 대만 개인정보보호법에 따라 개인정보를 처리하며, 유럽연합 일반 개인정보 보호법(GDPR), Apple App Store 심사 지침 및 Google API 서비스 사용자 데이터 정책을 참고하여 본 방침을 작성했습니다.',
      ],
    },
    {
      id: 'collect',
      heading: '2. 처리하는 데이터',
      blocks: [
        { sub: '2.1 계정 정보(Google 로그인을 선택한 경우에만 해당)' },
        '로그인은 선택 사항이며 클라우드 동기화에만 사용됩니다. 로그인 시 Google OAuth를 통해 다음 권한을 요청합니다:',
        {
          list: [
            '기본 프로필(userinfo.profile): 로그인된 계정을 기기 내 머리글자 배지로 표시하기 위해 Google 계정 이름과 고유 식별자만 읽으며(외부 프로필 이미지는 불러오지 않음), 브라우저 메모리에만 유지되고 탭을 닫으면 사라집니다.',
            'Google Drive 앱 전용 폴더(drive.appdata): ACACIA가 직접 생성한 파일만 읽고 쓸 수 있으며 Drive의 다른 파일에는 접근할 수 없습니다.',
          ],
        },
        '본 서비스는 이메일 주소, 연락처, 캘린더 또는 기타 Drive 파일을 요청하지 않습니다. 액세스 토큰은 브라우저의 sessionStorage에 최대 약 1시간 동안 보관되며 탭을 닫거나 로그아웃하면 삭제되고 Google에서도 철회됩니다. ‘로그인 유지’를 위해 localStorage에는 ‘이 기기에서 로그인했음’ 표시(고정값, 토큰·계정 ID·이름·이메일 미포함)만 저장해 사이트를 다시 열 때 한 번에 ‘동기화 계속’을 제공합니다. 여러 탭을 열어 두면 로그인된 탭이 유효한 토큰을 브라우저 내 BroadcastChannel로 본 사이트의 다른 탭에 전달합니다(서버를 거치지 않음). 로그아웃이나 전체 삭제 시 표시도 삭제됩니다.',
        { sub: '2.2 위치 정보(분실 방지 알림 생성 또는 거리순 정렬 시에만 해당)' },
        {
          list: [
            '좌표가 설정된 활성 알림이 있거나 「즐겨찾는 장소」에서 거리순 정렬을 선택한 경우에만 브라우저(또는 iOS)에 위치 권한을 요청합니다.',
            '웹 버전은 ACACIA가 열려 있는 동안 브라우저 위치 정보로 알림 장소 도착·출발 여부를 기기 내에서만 계산하며, 실시간 위치나 이동 경로를 외부로 전송하거나 저장하지 않습니다.',
            '알림 설정에서 「현재 위치 사용」을 누르면 해당 좌표가 알림 장소로 저장되어 본인 데이터(2.3 참조)의 일부로 기기 및 동기화된 Google Drive에 보관됩니다.',
            '「즐겨찾는 장소」 거리순 정렬 시 현재 위치를 1회 읽어 기기 내에서만 거리를 계산하며 저장하거나 전송하지 않습니다. 장소 자체의 좌표는 직접 입력하거나 장소 검색 결과(4절 참조)에서 가져옵니다.',
            '위치 정보는 광고, 마케팅, 프로파일링 또는 추적에 절대 사용되지 않으며 브라우저나 시스템 설정에서 언제든 권한을 철회할 수 있습니다.',
          ],
        },
        { sub: '2.3 사용자가 작성한 콘텐츠' },
        '일정, 할 일, 가계부 및 장보기 목록(보관함 및 정기 지출 템플릿 포함), 재고 및 생활용품, 구독, 즐겨찾는 장소, 분실 방지 알림, 공휴일 데이터, 캘린더에 작성한 하루 메모, 입력한 급여 설정(월급 또는 시급, 근무 시간, 휴게 시간, 근무 일정 표시), 아기의 애칭과 생일 및 언어·글자 크기·통화·국가 설정 등은 서비스 기능 제공에만 사용됩니다.',
        { sub: '2.4 기기 내 소규모 환경설정' },
        '앱을 열자마자 설정을 반영하기 위해 언어, 글자 크기, 테마, 완료된 할 일 접기 상태, 최근 사용한 일정 아이콘(기본 아이콘 코드 최대 6개) 및 최근 검색어(⌘K 검색창에서 즉시 삭제 가능)를 브라우저의 localStorage에 저장하며(최초 동의 화면에서 거부 시 즉시 삭제), 기기 외부로 전송되지 않습니다.',
        { sub: '2.5 알림' },
        '분실 방지 알림과 일정 알림은 푸시 서버를 거치지 않고 기기 브라우저(또는 iOS)의 로컬 알림으로 직접 표시됩니다. 일정 알림은 앱이 열려 있는 동안 기기가 직접 시간을 계산하며, 알림 설정은 일정과 함께 기기(클라우드 동기화를 켠 경우 Google Drive에도)에 저장되고 다른 서비스로 전송되지 않습니다.',
        { sub: '2.6 국가/지역 및 공휴일' },
        {
          list: [
            '공휴일 가져오기 시 브라우저의 시간대와 언어 설정으로 기본 국가를 기기 내에서만 추정하며 위치 권한을 사용하지 않고 외부로도 전송하지 않습니다.',
            '선택한 국가와 가져온 공휴일은 본인 데이터(2.3 참조)에 저장되며 언제든 캘린더의 공휴일 패널에서 삭제할 수 있습니다.',
            '공휴일 데이터는 앱에 내장되어 있어(4절 참조) 가져오기 시 외부 서버에 연결하거나 데이터를 전송하지 않습니다.',
          ],
        },
        { sub: '2.7 처리하지 않는 데이터' },
        '본 서비스는 자체 계정 시스템이 없으며 사용 통계, 충돌 보고서, 광고 식별자(IDFA 등), 기기 지문, 연락처, 사진 또는 건강 데이터를 수집하지 않습니다.',
      ],
    },
    {
      id: 'storage',
      heading: '3. 데이터 저장 위치 및 전송 보안',
      blocks: [
        { sub: '3.1 기기 우선 저장' },
        {
          list: [
            '주요 데이터는 브라우저의 IndexedDB(기본 데이터베이스 keyval-store 내 acacia-next 항목)에 저장됩니다.',
            '자동 백업 스냅샷은 별도의 IndexedDB 데이터베이스(acacia-backups)에 최신 7개까지 보관되며 오래된 항목은 자동 삭제됩니다.',
            '소규모 설정은 localStorage에, Google 액세스 토큰은 sessionStorage에 저장됩니다(2.1 참조). 다른 계정 로그인 시 데이터 혼합을 방지하기 위해 마지막 동기화 계정 식별자의 단방향 SHA-256 해시값(원본 계정 ID·이름·이메일 제외)만 localStorage에 기록되며 전체 삭제 시 함께 지워집니다.',
            '오프라인 캐시: 약관에 동의한 뒤에만 Service Worker를 등록하고 프로그램 및 자체 호스팅 글꼴 파일만 Cache Storage에 보관하며, 로컬 데이터 삭제 시 캐시와 함께 Service Worker 등록도 해제됩니다.',
          ],
        },
        { sub: '3.2 클라우드 동기화: 본인의 Google Drive에만 저장' },
        'Google 로그인 동기화를 켜면 본인의 Google Drive 「앱 전용 폴더」(appDataFolder)에만 기록됩니다. 다른 앱이나 Drive 화면에서는 보이지 않으며 다음 파일을 사용합니다:',
        {
          list: [
            'acacia_data_v2.json: 동기화용 전체 데이터.',
            'acacia_backup_v2.json: 최신 자동 백업 1건(동기화 파일과 분리 보관되며 설정에서 복원 가능).',
            'acacia_spaces_v1.json: 구버전 공유 캘린더 파일(기능 제거로 더 이상 읽거나 쓰지 않으며 전체 삭제 시 함께 삭제).',
            'acacia_data.json: 구버전 ACACIA 동기화 파일(최초 로그인 시 마이그레이션용으로만 읽고 수정하지 않음).',
          ],
        },
        { sub: '3.3 전송 및 암호화' },
        {
          list: [
            '브라우저와 Google 간의 모든 통신은 HTTPS(TLS)로 암호화되며 당사 서버를 거치지 않고 직접 전송됩니다.',
            'ACACIA는 별도의 종단간 암호화를 추가하지 않습니다. 기기 데이터는 OS와 브라우저가 보호하며 클라우드 파일은 Google 보안 정책에 따라 보호됩니다. 기기 화면 잠금 설정을 권장합니다.',
          ],
        },
        { sub: '3.4 당사는 데이터를 보유하지 않습니다' },
        '4절의 장소 검색 서비스에 검색어가 전달되는 것을 제외하면 당사는 개인 데이터를 저장하는 서버를 운영하지 않으므로 데이터를 열람하거나 대신 복구할 수 없습니다. JSON 내보내기와 자동 백업을 활용해 주세요.',
      ],
    },
    {
      id: 'third-party',
      heading: '4. 제3자 서비스',
      blocks: [
        '본 서비스는 필요한 경우에만 다음 서비스에 연결하며 각 서비스는 자체 개인정보 처리방침에 따라 데이터를 처리합니다:',
        {
          list: [
            'Google Identity Services(accounts.google.com): Google 로그인 동기화 버튼을 누를 때만 로드됩니다.',
            'Google OAuth 사용자 정보 API: 로그인 후 표시 이름과 고유 식별자만 가져오며 외부 프로필 이미지는 불러오지 않습니다(2.1 참조).',
            'Google Drive API: Drive 앱 전용 폴더의 ACACIA 파일을 읽고 씁니다(3.2 참조).',
            '장소 검색: 즐겨찾는 장소 추가 시 「온라인 검색」이 켜져 있으면 키워드 검색어가 Cloudflare Workers 프록시(bold-cloud-4bb3.s3311453038.workers.dev)로 전달되어 Google Places API에서 장소명·주소·영업시간·좌표를 조회합니다(위치나 다른 데이터는 제외). Google 지도 URL이나 좌표를 붙여 넣으면 기기 내에서만 분석되며, 장소 추가 창이나 설정에서 「온라인 검색」을 끄거나 직접 입력하면 아무것도 전송되지 않습니다.',
            '글꼴(자체 호스팅): 화면 글꼴 LINE Seed TW(Acacia Sans TW라는 이름의 서브셋 버전), LXGW WenKai TC, Noto Sans TC는 모두 SIL Open Font License 1.1이며 앱에 내장되어 ACACIA 자체 주소에서 불러옵니다. 한글 등 그 밖의 문자는 기기 시스템 글꼴을 사용하므로 Google Fonts(fonts.googleapis.com, fonts.gstatic.com)에 연결하지 않습니다.',
            'Cloudflare Pages: 웹 버전 호스팅 서비스로 보안 및 운영을 위해 연결 로그를 기록할 수 있습니다.',
            'Google 지도: 장소의 지도 링크를 누를 때만 새 탭에서 열립니다.',
            '공휴일 데이터: 대만 행정원 인사행정총처, 중국 국무원 공고(holiday-cn), 한국 우주항공청 월력요항(holidays-kr) 및 오픈소스 date-holidays 데이터를 빌드 시 내장하며 사용 중 외부에 연결하지 않습니다.',
          ],
        },
        'Google 개인정보 처리방침: https://policies.google.com/privacy',
        'Cloudflare 개인정보 처리방침: https://www.cloudflare.com/privacypolicy/',
        { sub: '광고 및 추적 없음' },
        '본 서비스는 광고를 표시하지 않으며 제3자 광고 추적기나 분석 도구를 사용하지 않고 데이터를 판매·공유하지 않습니다.',
        { sub: 'App 개인정보 보호 표시: 데이터 수집 안 함' },
        'Apple App Store 기준에 따라 ACACIA는 「데이터 수집 안 함(Data Not Collected)」으로 신고합니다. 당사 서버가 없으며 추적·광고·분석 SDK도 포함되어 있지 않습니다.',
        { sub: 'Google API 제한적 사용 공개' },
        'ACACIA의 Google API 수신 정보 사용 및 전송은 제한적 사용(Limited Use) 요건을 포함한 Google API 서비스 사용자 데이터 정책(https://developers.google.com/terms/api-services-user-data-policy)을 준수합니다.',
      ],
    },
    {
      id: 'retention',
      heading: '5. 데이터 보관 기간',
      blocks: [
        {
          list: [
            '로컬 데이터: 앱에서 삭제하거나 「모든 데이터 삭제」 또는 브라우저 사이트 데이터를 지울 때까지 보관됩니다.',
            '자동 백업: 기기에 최대 7개 보관되며 Drive 백업 슬롯에는 최신 1개만 유지됩니다.',
            '클라우드 동기화 파일: 직접 삭제할 때까지 Google Drive에 보관됩니다(6절 참조).',
            'Google 액세스 토큰: 최대 약 1시간 유효하며 탭 종료 또는 로그아웃 시 삭제됩니다.',
            '최근 삭제된 항목 및 휴지통: 삭제된 일정과 할 일은 각각 30일간 보관 후 영구 삭제됩니다.',
            '동기화 삭제 표시: 다른 기기와의 삭제 동기화를 위해 항목 ID와 삭제 시각만 기록하며 180일 후 자동 제거됩니다.',
          ],
        },
      ],
    },
    {
      id: 'rights',
      heading: '6. 사용자의 권리 및 데이터 관리',
      blocks: [
        '개인정보보호법 및 GDPR에 따라 데이터 열람, 사본 다운로드, 정정, 삭제 및 처리 중지를 직접 앱 내에서 수행할 수 있습니다:',
        { sub: '6.1 열람 및 내보내기(데이터 이동권)' },
        '「설정 → 데이터 백업 및 이전」에서 전체 데이터를 JSON으로 내보내거나 가계부 내역을 CSV로 다운로드할 수 있습니다.',
        '같은 화면에서 일정을 표준 iCalendar(.ics) 파일로 내보내거나 외부 .ics 파일을 가져올 수 있으며 모든 처리는 기기 내에서 이루어집니다.',
        '가계부나 같은 화면에서 대만 전자 영수증 CSV를 가져올 수도 있습니다. 파일은 기기에서만 분석되고 업로드되지 않으며, 가져온 기록에는 가게, 품목, 금액, 날짜, 영수증 번호(중복 방지용)만 남고 캐리어 번호와 판매자 사업자 번호는 저장하지 않습니다.',
        { sub: '6.2 정정 및 복원' },
        '모든 항목은 앱에서 바로 수정할 수 있으며 「설정 → 백업 기록」 또는 클라우드 백업 복원 버튼으로 스냅샷을 복원할 수 있습니다(복원 전 현재 데이터가 자동 백업됩니다).',
        { sub: '6.3 기기 및 클라우드 모든 데이터 삭제' },
        {
          list: [
            '(권장) 먼저 「JSON 내보내기」로 백업 사본을 저장합니다.',
            '클라우드 데이터도 함께 삭제하려면 먼저 Google 계정으로 로그인합니다.',
            '「설정 → 모든 데이터 삭제」에서 삭제를 실행하고 확인합니다.',
            'Drive 앱 전용 폴더의 ACACIA 파일(acacia_data_v2.json, acacia_backup_v2.json, acacia_spaces_v1.json, acacia_data.json)을 삭제하고 권한을 철회한 뒤 기기의 모든 데이터와 캐시를 완전히 지웁니다.',
          ],
        },
        'Google Drive 웹 설정의 「앱 관리」 또는 Google 계정 연결 관리(https://myaccount.google.com/connections)에서도 직접 삭제·철회할 수 있습니다.',
        { sub: '6.4 동의 철회' },
        '언제든 Google에서 로그아웃하여 동기화를 중단하거나 브라우저·시스템 설정에서 위치 및 알림 권한을 끌 수 있으며, 「설정 → 클라우드 동기화」에서 기기의 로컬 데이터는 유지한 채 Google Drive 클라우드 사본만 삭제하고 동기화를 중지할 수도 있습니다.',
      ],
    },
    {
      id: 'children',
      heading: '7. 아동의 개인정보 보호',
      blocks: ['본 서비스는 만 13세 미만 아동을 대상으로 하지 않으며 고의로 아동의 개인정보를 수집하지 않습니다. 미성년자는 법정대리인의 동의를 받아 이용해야 합니다.', '아기 개월 수는 보호자를 위한 선택 기능입니다. 입력한 애칭과 생일은 다른 데이터와 함께 기기에(동기화를 켠 경우 본인의 Google Drive에도) 저장될 뿐 저희에게 전송되지 않으며, 「설정」에서 언제든 삭제할 수 있습니다.'],
    },
    {
      id: 'changes',
      heading: '8. 방침의 변경',
      blocks: ['기능 또는 법령 변경 시 본 방침을 개정할 수 있으며 개정 시 「최종 수정일」을 업데이트하고 중요한 변경은 앱 내에 공지합니다.'],
    },
    {
      id: 'contact',
      heading: '9. 문의하기',
      blocks: ['본 방침이나 데이터와 관련한 문의·요청은 {email} 로 보내주시면 신속히 답변드리겠습니다.'],
    },
  ],
}

export const fr: PolicyDoc = {
  title: 'Politique de confidentialité',
  eyebrow: 'Vos données restent avec vous',
  dates: { effective: 'Date d’entrée en vigueur : ', updated: 'Dernière mise à jour : ' },
  toc: 'Sommaire',
  summaryTitle: 'En bref',
  summary: [
    'Toutes les fonctionnalités sont accessibles sans créer de compte. Par défaut, vos données restent uniquement dans le navigateur de cet appareil (IndexedDB).',
    'Si vous activez la synchronisation Google, vos données sont enregistrées uniquement dans le dossier dédié à l’application de votre propre Google Drive. Nous n’exploitons aucun serveur ni base de données contenant vos données.',
    'La géolocalisation sert uniquement aux rappels anti-oubli (arrivée/départ) et au tri par distance de vos lieux favoris ; tout est calculé sur votre appareil et jamais envoyé à des tiers.',
    'Aucune publicité, aucun outil d’analyse ni traceur. Nous ne vendons ni ne partageons jamais vos données.',
    'Vous pouvez à tout moment exporter vos données (JSON, CSV, .ics), restaurer une sauvegarde ou supprimer toutes les données locales et cloud depuis les Réglages.',
  ],
  sections: [
    {
      id: 'scope',
      heading: '1. Champ d’application',
      blocks: [
        'La présente politique explique comment le développeur et exploitant d’ACACIA Everyday (« ACACIA », le « Service », « nous ») traite les données lorsque vous utilisez l’application web (https://acaciaeveryday.pages.dev) et la future application iOS.',
        'Nous traitons les données conformément à la loi taïwanaise sur la protection des données personnelles, en tenant compte du RGPD européen (GDPR), des directives de l’App Store d’Apple et de la politique relative aux données utilisateur des services API Google.',
      ],
    },
    {
      id: 'collect',
      heading: '2. Données traitées',
      blocks: [
        { sub: '2.1 Informations de compte (uniquement si vous vous connectez avec Google)' },
        'La connexion est facultative et ne sert qu’à la synchronisation cloud via Google OAuth avec les autorisations suivantes :',
        {
          list: [
            'Profil de base (userinfo.profile) : lit uniquement le nom et l’identifiant du compte Google afin d’afficher un badge d’initiale généré localement (aucun avatar externe n’est chargé), gardé uniquement en mémoire vive jusqu’à la fermeture de l’onglet.',
            'Dossier dédié Google Drive (drive.appdata) : permet uniquement de lire et d’écrire les fichiers créés par ACACIA, sans accès au reste de votre Drive.',
          ],
        },
        'Nous ne demandons ni votre adresse e-mail, ni vos contacts, ni votre agenda Google. Le jeton d’accès est gardé dans sessionStorage pendant environ une heure au maximum et révoqué à la déconnexion. Pour rester connecté, localStorage ne contient qu’un repère « connecté sur cet appareil » (valeur fixe, sans jeton, identifiant, nom ni e-mail) qui permet de proposer « Reprendre la synchro » en un geste à la réouverture. Si le site est ouvert dans plusieurs onglets, un onglet connecté transmet son jeton encore valide aux autres onglets du site via le BroadcastChannel du navigateur (aucun serveur). Le repère est supprimé à la déconnexion ou lors de l’effacement complet.',
        { sub: '2.2 Localisation (uniquement pour les rappels géolocalisés ou le tri par distance)' },
        {
          list: [
            'La permission de localisation n’est demandée que si un rappel actif possède des coordonnées ou si vous triez vos lieux favoris par distance.',
            'Pendant que l’application web est ouverte, la détection d’arrivée ou de départ s’effectue entièrement sur votre appareil sans jamais transmettre ni enregistrer d’historique de déplacements.',
            'Lorsque vous appuyez sur « Utiliser la position actuelle » dans un rappel, ces coordonnées sont enregistrées dans vos données personnelles (voir 2.3).',
            'Lors du tri par distance des lieux favoris, votre position est lue une seule fois localement sans être conservée ni transmise. Les coordonnées d’un lieu proviennent de votre saisie ou de la recherche de lieux (section 4).',
            'La localisation n’est jamais utilisée à des fins publicitaires ou de profilage et peut être révoquée à tout moment dans les réglages du navigateur.',
          ],
        },
        { sub: '2.3 Contenu que vous créez' },
        'Événements, tâches, dépenses et listes d’achats (archives et dépenses récurrentes incluses), stocks, abonnements, lieux favoris, rappels, jours fériés importés, notes du jour écrites dans le calendrier, réglages de paie saisis (salaire mensuel ou taux horaire, horaires, pauses et services marqués), surnoms et dates de naissance des bébés et préférences (langue, taille du texte, devise, pays) servent exclusivement à fournir les fonctionnalités du Service.',
        { sub: '2.4 Petites préférences locales' },
        'La langue, la taille du texte, le thème, l’état replié des tâches terminées, les icônes d’événement récemment utilisées (jusqu’à 6 codes d’icônes intégrées) et les recherches récentes (effaçables en un clic dans ⌘K) sont enregistrés dans localStorage (et effacés immédiatement en cas de refus initial) sans jamais quitter votre appareil.',
        { sub: '2.5 Notifications' },
        'Les rappels anti-oubli et les rappels d’événements utilisent les notifications locales du navigateur (ou d’iOS), affichées directement par votre appareil sans serveur push. Les rappels d’événements sont calculés par votre appareil uniquement lorsque l’app est ouverte ; le réglage est enregistré avec l’événement sur votre appareil (et dans votre Google Drive si la synchronisation est activée) et n’est envoyé à aucun autre service.',
        { sub: '2.6 Pays / région et jours fériés' },
        {
          list: [
            'Lors de l’importation de jours fériés, le pays suggéré par défaut est déduit localement du fuseau horaire et de la langue du navigateur, sans géolocalisation ni envoi externe.',
            'Le pays choisi et les jours fériés importés font partie de vos données (voir 2.3) et peuvent être effacés à tout moment depuis le calendrier.',
            'Les données de jours fériés sont intégrées à l’application lors de la compilation (voir section 4) ; aucune connexion externe n’a lieu lors de l’importation.',
          ],
        },
        { sub: '2.7 Données non collectées' },
        'Nous n’avons pas de système de compte propre et ne collectons aucune statistique d’utilisation, rapport de plantage, identifiant publicitaire (IDFA), empreinte d’appareil, contact, photo ou donnée de santé.',
      ],
    },
    {
      id: 'storage',
      heading: '3. Stockage et sécurité des transferts',
      blocks: [
        { sub: '3.1 Stockage local prioritaire' },
        {
          list: [
            'Vos données principales sont stockées dans l’IndexedDB du navigateur (entrée acacia-next de la base par défaut keyval-store).',
            'Les sauvegardes automatiques sont conservées dans une base IndexedDB distincte (acacia-backups), jusqu’aux 7 plus récentes.',
            'Les préférences légères sont dans localStorage et le jeton Google dans sessionStorage (voir 2.1). Seule une empreinte unidirectionnelle SHA-256 du dernier compte synchronisé (sans identifiant brut, nom ni e-mail) est conservée localement pour éviter de mélanger deux comptes et supprimée lors de l’effacement complet.',
            'Cache hors ligne : enregistré uniquement après votre accord, le Service Worker et Cache Storage ne conservent que les fichiers du programme et les polices auto-hébergées, et sont désinscrit/vidé lors de l’effacement local.',
          ],
        },
        { sub: '3.2 Synchronisation cloud : uniquement dans votre Google Drive' },
        'Lorsque la synchronisation Google est activée, les données sont écrites uniquement dans le dossier caché appDataFolder de votre propre Google Drive :',
        {
          list: [
            'acacia_data_v2.json : données complètes de synchronisation.',
            'acacia_backup_v2.json : dernière sauvegarde automatique (restaurable depuis les Réglages, séparée du fichier de synchronisation).',
            'acacia_spaces_v1.json : ancien fichier de calendriers partagés (fonctionnalité retirée ; supprimé lors de « Supprimer toutes les données »).',
            'acacia_data.json : ancien fichier de synchronisation lu une seule fois pour la migration initiale sans être modifié.',
          ],
        },
        { sub: '3.3 Transmission et chiffrement' },
        {
          list: [
            'Toutes les connexions entre votre navigateur et Google utilisent le chiffrement HTTPS (TLS) directement entre votre appareil et Google.',
            'ACACIA n’ajoute pas de chiffrement de bout en bout supplémentaire ; protégez votre appareil par verrouillage d’écran et évitez la synchronisation sur un ordinateur partagé.',
          ],
        },
        { sub: '3.4 Nous ne détenons pas vos données' },
        'Hormis la requête envoyée au service de recherche de lieux (section 4), nous n’exploitons aucun serveur stockant vos données et ne pouvons ni les consulter ni les restaurer à votre place.',
      ],
    },
    {
      id: 'third-party',
      heading: '4. Services tiers',
      blocks: [
        'Le Service ne communique avec les services suivants qu’en cas de besoin, chacun selon sa propre politique :',
        {
          list: [
            'Google Identity Services (accounts.google.com) : chargé uniquement lors du clic sur la connexion Google.',
            'API Google OAuth userinfo : récupère uniquement votre nom et identifiant après connexion sans charger d’avatar externe (voir 2.1).',
            'API Google Drive : lit et écrit les fichiers ACACIA dans appDataFolder (voir 3.2).',
            'Recherche de lieux : lorsque la « Recherche en ligne » est activée lors de l’ajout d’un lieu, une recherche par mot-clé envoie uniquement le texte saisi au proxy Cloudflare Workers (bold-cloud-4bb3.s3311453038.workers.dev) qui interroge Google Places API. Coller un lien Google Maps ou des coordonnées est analysé localement sans connexion, et vous pouvez désactiver la « Recherche en ligne » à tout moment (dans la fenêtre d’ajout ou les Réglages) ou saisir manuellement pour ne rien transmettre.',
            'Polices (auto-hébergées) : les polices de l’interface LINE Seed TW (sous-ensemble nommé Acacia Sans TW), LXGW WenKai TC et Noto Sans TC (OFL-1.1) sont intégrées à l’application et chargées depuis l’adresse d’ACACIA ; le coréen et les autres écritures utilisent les polices système, sans aucune connexion à Google Fonts (fonts.googleapis.com, fonts.gstatic.com).',
            'Cloudflare Pages : héberge l’application web et peut journaliser les connexions à des fins de sécurité.',
            'Google Maps : ouvert dans un nouvel onglet uniquement lorsque vous cliquez sur un lien de carte.',
            'Données de jours fériés : issues de la DGPA (Taïwan), holiday-cn (Chine), holidays-kr (Corée) et date-holidays, intégrées lors du build sans connexion externe à l’usage.',
          ],
        },
        'Politique de confidentialité de Google : https://policies.google.com/privacy',
        'Politique de confidentialité de Cloudflare : https://www.cloudflare.com/privacypolicy/',
        { sub: 'Sans publicité ni pistage' },
        'Aucun affichage publicitaire, aucun traceur ni outil d’analyse tiers (tel que Google Analytics), et aucune vente ou partage de données.',
        { sub: 'Étiquette App Store : Données non collectées' },
        'Selon les définitions « Confidentialité de l’app » d’Apple, ACACIA déclare « Données non collectées (Data Not Collected) » et n’embarque aucun SDK publicitaire ou analytique.',
        { sub: 'Déclaration d’utilisation limitée des API Google' },
        'L’utilisation et le transfert des informations reçues des API Google respectent la politique relative aux données utilisateur des services API Google (https://developers.google.com/terms/api-services-user-data-policy), y compris les exigences d’utilisation limitée (Limited Use).',
      ],
    },
    {
      id: 'retention',
      heading: '5. Durée de conservation',
      blocks: [
        {
          list: [
            'Données locales : conservées jusqu’à leur suppression dans l’application ou l’effacement des données du navigateur.',
            'Sauvegardes automatiques : jusqu’à 7 sur l’appareil et la plus récente dans l’emplacement de sauvegarde Drive.',
            'Fichiers Google Drive : conservés jusqu’à leur suppression par vos soins (section 6).',
            'Jeton d’accès Google : valide environ une heure maximum, supprimé à la fermeture de l’onglet ou à la déconnexion.',
            'Suppressions récentes et corbeille : événements et tâches supprimés conservés 30 jours avant purge définitive automatique.',
            'Marqueurs de suppression : ne gardent que l’identifiant et l’horodatage pendant 180 jours pour synchroniser les suppressions entre appareils.',
          ],
        },
      ],
    },
    {
      id: 'rights',
      heading: '6. Vos droits et contrôles',
      blocks: [
        'Conformément au RGPD et à la législation applicable, vous exercez directement vos droits d’accès, de portabilité, de rectification et d’effacement dans l’application :',
        { sub: '6.1 Accès et exportation (portabilité)' },
        'Dans « Réglages → Sauvegarde et transfert », exportez toutes vos données en JSON ou vos dépenses en CSV.',
        'Vous pouvez également exporter votre calendrier au format standard iCalendar (.ics) ou importer un fichier .ics localement sur votre appareil.',
        'Vous pouvez aussi importer des fichiers CSV d’e-factures taïwanaises depuis le registre ou le même écran. Ils sont analysés uniquement sur votre appareil, sans envoi ; chaque dépense importée conserve le magasin, l’article, le montant, la date et le numéro de facture (pour éviter les doublons). Les numéros de support et numéros fiscaux des vendeurs ne sont jamais enregistrés.',
        { sub: '6.2 Rectification et restauration' },
        'Modifiez tout contenu directement ou restaurez une sauvegarde locale ou cloud en un clic depuis les Réglages.',
        { sub: '6.3 Supprimer toutes les données locales et cloud' },
        {
          list: [
            '(Recommandé) Exportez d’abord une copie JSON.',
            'Connectez-vous à Google si vous souhaitez aussi supprimer les fichiers du Drive.',
            'Ouvrez « Réglages → Supprimer toutes les données » et confirmez.',
            'Le Service supprime les fichiers ACACIA du dossier appDataFolder (acacia_data_v2.json, acacia_backup_v2.json, acacia_spaces_v1.json et acacia_data.json), révoque l’accès, puis efface toutes les données locales, sauvegardes, préférences et caches.',
          ],
        },
        'Vous pouvez aussi révoquer l’accès depuis Google Drive ou la page des applications tierces de votre compte Google (https://myaccount.google.com/connections).',
        { sub: '6.4 Retrait du consentement' },
        'Déconnectez-vous de Google, supprimez uniquement la copie cloud depuis « Réglages → Synchronisation cloud » tout en gardant vos données locales, ou coupez les permissions de localisation et de notification à tout moment.',
      ],
    },
    {
      id: 'children',
      heading: '7. Protection des mineurs',
      blocks: ['Le Service n’est pas destiné aux enfants de moins de 13 ans et ne collecte sciemment aucune donnée personnelle d’enfants. Les mineurs doivent obtenir l’accord de leur représentant légal.', 'L’âge de bébé est une fonction facultative destinée aux parents et aux personnes qui s’occupent d’un enfant : le surnom et la date de naissance saisis restent avec vos autres données sur votre appareil (et dans votre propre Google Drive si la synchronisation est activée). Nous ne les recevons pas, et vous pouvez les supprimer à tout moment dans les réglages.'],
    },
    {
      id: 'changes',
      heading: '8. Modifications de la politique',
      blocks: ['En cas de mise à jour liée aux fonctionnalités ou à la loi, la date de « Dernière mise à jour » sera actualisée et tout changement majeur sera signalé dans l’application.'],
    },
    {
      id: 'contact',
      heading: '9. Nous contacter',
      blocks: ['Pour toute question ou demande concernant cette politique ou vos données, écrivez-nous à {email}.'],
    },
  ],
}

export const de: PolicyDoc = {
  title: 'Datenschutzerklärung',
  eyebrow: 'Ihre Daten bleiben bei Ihnen',
  dates: { effective: 'Gültig ab: ', updated: 'Zuletzt aktualisiert: ' },
  toc: 'Inhalt',
  summaryTitle: 'Auf einen Blick',
  summary: [
    'Alle Funktionen sind ohne Registrierung nutzbar. Standardmäßig werden Ihre Daten ausschließlich im Browser dieses Geräts (IndexedDB) gespeichert.',
    'Wenn Sie die Google-Synchronisierung aktivieren, werden Daten nur im App-spezifischen Ordner Ihres eigenen Google Drive abgelegt. Wir betreiben keine eigenen Server oder Datenbanken für Ihre Inhalte.',
    'Standortdaten werden ausschließlich lokal auf Ihrem Gerät für „Nicht-vergessen-Erinnerungen“ und die Entfernungssortierung Ihrer Lieblingsorte berechnet und niemals übertragen.',
    'Keine Werbung, keine Analyse-Tools, keine Tracker. Wir verkaufen oder teilen Ihre Daten niemals.',
    'Sie können jederzeit JSON-, CSV- oder Kalenderdateien (.ics) exportieren, automatische Backups wiederherstellen oder alle lokalen und Cloud-Daten in den Einstellungen löschen.',
  ],
  sections: [
    {
      id: 'scope',
      heading: '1. Geltungsbereich',
      blocks: [
        'Diese Datenschutzerklärung erläutert, wie der Entwickler und Betreiber von ACACIA Everyday („ACACIA“, der „Dienst“, „wir“) Daten bei der Nutzung der Web-App (https://acaciaeveryday.pages.dev) und der geplanten iOS-App verarbeitet.',
        'Wir verarbeiten personenbezogene Daten gemäß dem taiwanischen Datenschutzgesetz sowie unter Berücksichtigung der EU-Datenschutz-Grundverordnung (DSGVO / GDPR), der Apple App Store Richtlinien und der Google API Services User Data Policy.',
      ],
    },
    {
      id: 'collect',
      heading: '2. Verarbeitete Daten',
      blocks: [
        { sub: '2.1 Kontoinformationen (nur bei optionaler Google-Anmeldung)' },
        'Die Anmeldung ist freiwillig und dient ausschließlich der Cloud-Synchronisierung über Google OAuth mit folgenden Berechtigungen:',
        {
          list: [
            'Basisprofil (userinfo.profile): liest nur Anzeigenamen und Kennung Ihres Google-Kontos zur Anzeige eines lokal erzeugten Initial-Abzeichens (es wird kein externes Profilbild geladen); bleibt nur im Arbeitsspeicher bis zum Schließen des Tabs.',
            'App-spezifischer Google-Drive-Ordner (drive.appdata): erlaubt nur das Lesen und Schreiben von Dateien, die ACACIA selbst erstellt hat, ohne Zugriff auf andere Drive-Dateien.',
          ],
        },
        'Wir fragen weder E-Mail-Adresse noch Kontakte oder Google-Kalender ab. Das Zugriffstoken wird maximal etwa eine Stunde in sessionStorage gehalten und beim Abmelden bei Google widerrufen. Für „Angemeldet bleiben“ speichert localStorage nur eine Markierung „auf diesem Gerät angemeldet“ (fester Wert, ohne Token, Konto-ID, Namen oder E-Mail), damit beim erneuten Öffnen ein Tippen auf „Synchronisierung fortsetzen“ genügt. Ist die Website in mehreren Tabs geöffnet, gibt ein angemeldeter Tab sein noch gültiges Token über den BroadcastChannel des Browsers an die anderen Tabs der Website weiter (ohne Server). Die Markierung wird beim Abmelden oder vollständigen Löschen entfernt.',
        { sub: '2.2 Standortdaten (nur bei Ortserinnerungen oder Entfernungssortierung)' },
        {
          list: [
            'Die Standortberechtigung wird nur angefordert, wenn eine aktive Erinnerung Koordinaten besitzt oder Sie Lieblingsorte nach Entfernung sortieren.',
            'Solange die Web-App geöffnet ist, prüft das Gerät lokal Ankunft oder Verlassen eines Ortes; Live-Standorte oder Bewegungsprofile werden weder gespeichert noch gesendet.',
            'Tippen Sie in einer Erinnerung auf „Aktuellen Standort verwenden“, werden diese Koordinaten als Teil Ihrer Inhalte gespeichert (siehe 2.3).',
            'Bei der Entfernungssortierung wird Ihr Standort einmalig lokal berechnet und nicht gespeichert. Ortskoordinaten stammen aus Ihrer Eingabe oder der Ortssuche (Abschnitt 4).',
            'Standortdaten werden niemals für Werbung oder Tracking genutzt und können jederzeit in den Browser- oder Systemeinstellungen entzogen werden.',
          ],
        },
        { sub: '2.3 Von Ihnen erstellte Inhalte' },
        'Termine, Aufgaben, Ausgaben und Einkaufslisten (einschließlich Archiven und Fixkosten-Vorlagen), Vorräte, Abonnements, Lieblingsorte, Erinnerungen, importierte Feiertage, im Kalender geschriebene Tagesnotizen, eingegebene Lohneinstellungen (Monats- oder Stundenlohn, Arbeitszeiten, Pausen und markierte Schichten), Spitznamen und Geburtstage von Babys sowie Einstellungen (Sprache, Schriftgröße, Währung, Land) dienen ausschließlich der Bereitstellung der App-Funktionen.',
        { sub: '2.4 Kleine Geräteeinstellungen' },
        'Sprache, Schriftgröße, Designmodus, Einklappstatus erledigter Aufgaben, zuletzt verwendete Terminsymbole (bis zu 6 Codes integrierter Symbole) und letzte Suchbegriffe (in ⌘K per Klick löschbar) werden im localStorage gespeichert (und bei Ablehnung sofort gelöscht) und verlassen Ihr Gerät nicht.',
        { sub: '2.5 Benachrichtigungen' },
        'Ortserinnerungen und Terminerinnerungen nutzen lokale Browser- bzw. iOS-Mitteilungen direkt auf Ihrem Gerät ohne Push-Server. Terminerinnerungen werden nur bei geöffneter App von Ihrem Gerät berechnet; die Einstellung wird mit dem Termin auf Ihrem Gerät (und bei aktivierter Cloud-Synchronisierung in Ihrem Google Drive) gespeichert und an keinen anderen Dienst gesendet.',
        { sub: '2.6 Land / Region und gesetzliche Feiertage' },
        {
          list: [
            'Beim Feiertagsimport schätzt die App das Standardland lokal anhand der Zeitzone und Browsersprache ohne Standortabfrage oder Datenübertragung.',
            'Das gewählte Land und importierte Feiertage werden als Teil Ihrer Daten gespeichert (siehe 2.3) und können jederzeit im Kalender gelöscht werden.',
            'Feiertagsdaten sind fest in die App eingebaut (Quellen in Abschnitt 4); beim Import erfolgt keine Verbindung zu externen Diensten.',
          ],
        },
        { sub: '2.7 Daten, die wir nicht verarbeiten' },
        'Der Dienst besitzt kein eigenes Kontosystem und erhebt keine Nutzungsanalysen, Absturzberichte, Werbe-IDs (wie IDFA), Geräte-Fingerprints, Kontakte, Fotos oder Gesundheitsdaten.',
      ],
    },
    {
      id: 'storage',
      heading: '3. Speicherort und Übertragungssicherheit',
      blocks: [
        { sub: '3.1 Vorrangige Speicherung auf Ihrem Gerät' },
        {
          list: [
            'Ihre Hauptdaten liegen in der IndexedDB des Browsers (Eintrag acacia-next in der Standarddatenbank keyval-store).',
            'Automatische Backup-Snapshots werden in einer separaten IndexedDB-Datenbank (acacia-backups) mit bis zu 7 Versionen gespeichert.',
            'Kleine Einstellungen liegen im localStorage, das Google-Token im sessionStorage (siehe 2.1). Ein nicht umkehrbarer SHA-256-Hash des zuletzt synchronisierten Kontos (ohne Roh-ID, Namen oder E-Mail) verhindert versehentliches Zusammenführen verschiedener Konten und wird beim vollständigen Löschen entfernt.',
            'Offline-Cache: erst nach Ihrer Zustimmung registriert der Dienst den Service Worker und speichert Programmdateien sowie selbst gehostete Schriftarten im Cache Storage; beim lokalen Löschen wird auch der Service Worker abgemeldet.',
          ],
        },
        { sub: '3.2 Cloud-Synchronisierung: nur in Ihrem eigenen Google Drive' },
        'Bei aktiver Synchronisierung schreibt die App ausschließlich in den versteckten Ordner appDataFolder Ihres eigenen Google Drive:',
        {
          list: [
            'acacia_data_v2.json: vollständige Synchronisierungsdaten.',
            'acacia_backup_v2.json: neuestes automatisches Backup (in den Einstellungen wiederherstellbar, getrennt von der Sync-Datei).',
            'acacia_spaces_v1.json: alte Datei früherer geteilter Kalender (wird nicht mehr genutzt und beim vollständigen Löschen entfernt).',
            'acacia_data.json: alte ACACIA-Synchronisierungsdatei, die beim ersten Anmelden nur einmalig zur Migration gelesen wird.',
          ],
        },
        { sub: '3.3 Übertragung und Verschlüsselung' },
        {
          list: [
            'Alle Verbindungen zwischen Ihrem Browser und Google erfolgen direkt und per HTTPS (TLS) verschlüsselt ohne Umweg über unsere Server.',
            'ACACIA fügt keine zusätzliche Ende-zu-Ende-Verschlüsselung hinzu; wir empfehlen eine Bildschirmsperre und raten von der Anmeldung an gemeinsam genutzten Computern ab.',
          ],
        },
        { sub: '3.4 Wir speichern Ihre Daten nicht' },
        'Abgesehen von Suchbegriffen bei Nutzung der Ortssuche (Abschnitt 4) betreiben wir keine Server mit Ihren Daten und können diese weder einsehen noch für Sie wiederherstellen.',
      ],
    },
    {
      id: 'third-party',
      heading: '4. Dienste von Drittanbietern',
      blocks: [
        'Der Dienst verbindet sich nur bei Bedarf mit folgenden Diensten, für die jeweils deren eigene Datenschutzerklärungen gelten:',
        {
          list: [
            'Google Identity Services (accounts.google.com): wird nur beim Klick auf die Google-Anmeldung geladen.',
            'Google OAuth Userinfo API: ruft nach der Anmeldung nur Anzeigenamen und Kennung ohne externes Profilbild ab (siehe 2.1).',
            'Google Drive API: liest und schreibt ACACIA-Dateien im appDataFolder (siehe 3.2).',
            'Ortssuche: bei aktivierter „Online-Suche“ sendet eine Stichwortsuche beim Hinzufügen eines Ortes nur den Suchtext an den Cloudflare-Workers-Proxy (bold-cloud-4bb3.s3311453038.workers.dev) zur Abfrage der Google Places API. Eingefügte Google-Maps-Links oder Koordinaten werden rein lokal ausgewertet, und Sie können die „Online-Suche“ jederzeit im Dialog oder in den Einstellungen deaktivieren bzw. Felder manuell ausfüllen, sodass nichts übertragen wird.',
            'Schriftarten (selbst gehostet): Die Oberflächenschriften LINE Seed TW (als Teilmenge unter dem Namen Acacia Sans TW), LXGW WenKai TC und Noto Sans TC (OFL-1.1) sind in die App eingebettet und werden von ACACIAs eigener Adresse geladen; Koreanisch und andere Schriften nutzen Systemschriften, sodass keinerlei Verbindung zu Google Fonts (fonts.googleapis.com, fonts.gstatic.com) erfolgt.',
            'Cloudflare Pages: hostet die Web-App und kann Verbindungsdaten zu Sicherheits- und Betriebszwecken protokollieren.',
            'Google Maps: wird nur beim Antippen eines Kartenlinks in einem neuen Tab geöffnet.',
            'Feiertagsdaten: Daten der DGPA (Taiwan), holiday-cn (China), holidays-kr (Korea) und date-holidays werden beim Build eingebettet, ohne Laufzeitverbindung zu diesen Quellen.',
          ],
        },
        'Datenschutzerklärung von Google: https://policies.google.com/privacy',
        'Datenschutzerklärung von Cloudflare: https://www.cloudflare.com/privacypolicy/',
        { sub: 'Keine Werbung und kein Tracking' },
        'Keine Werbeanzeigen, keine Drittanbieter-Tracker oder Analyse-Tools (wie Google Analytics) und kein Verkauf oder Teilen Ihrer Daten.',
        { sub: 'App-Datenschutzkennzeichnung: Daten werden nicht erfasst' },
        'Gemäß den Apple-App-Store-Definitionen deklariert ACACIA „Daten werden nicht erfasst (Data Not Collected)“ und enthält keinerlei Tracking-, Werbe- oder Analyse-SDKs.',
        { sub: 'Erklärung zur eingeschränkten Nutzung von Google-APIs' },
        'Die Nutzung und Weitergabe von über Google-APIs erhaltenen Informationen erfolgt im Einklang mit der Google API Services User Data Policy (https://developers.google.com/terms/api-services-user-data-policy) einschließlich der Anforderungen zur eingeschränkten Nutzung (Limited Use).',
      ],
    },
    {
      id: 'retention',
      heading: '5. Speicherdauer',
      blocks: [
        {
          list: [
            'Lokale Daten: bleiben erhalten, bis Sie diese in der App löschen oder die Browser-Website-Daten leeren.',
            'Automatische Backups: bis zu 7 lokal auf dem Gerät sowie jeweils das neueste im Drive-Backup-Slot.',
            'Cloud-Dateien: bleiben in Ihrem Google Drive, bis Sie sie löschen (Abschnitt 6).',
            'Google-Zugriffstoken: höchstens etwa eine Stunde gültig; wird beim Schließen des Tabs oder Abmelden gelöscht.',
            'Zuletzt gelöscht und Papierkorb: gelöschte Termine und Aufgaben bleiben 30 Tage wiederherstellbar und werden danach automatisch endgültig entfernt.',
            'Löschmarkierungen für die Synchronisierung: speichern 180 Tage lang nur ID und Löschzeitpunkt, damit andere Geräte Löschungen übernehmen.',
          ],
        },
      ],
    },
    {
      id: 'rights',
      heading: '6. Ihre Rechte und Datenkontrolle',
      blocks: [
        'Nach DSGVO und Datenschutzrecht können Sie Auskunft, Datenübertragbarkeit, Berichtigung und Löschung direkt selbst in der App ausüben:',
        { sub: '6.1 Auskunft und Export (Datenübertragbarkeit)' },
        'Unter „Einstellungen → Datensicherung & Umzug“ laden Sie alle Daten als JSON oder Ihre Ausgaben als CSV herunter.',
        'Dort können Sie Ihren Kalender auch als Standarddatei (.ics) exportieren oder eine .ics-Datei lokal auf Ihrem Gerät importieren.',
        'Außerdem können Sie taiwanische E-Rechnungs-CSV-Dateien im Haushaltsbuch oder an derselben Stelle importieren. Die Dateien werden nur auf Ihrem Gerät ausgewertet und nicht hochgeladen; jeder importierte Eintrag behält Geschäft, Artikel, Betrag, Datum und Rechnungsnummer (gegen doppelte Importe). Trägernummern und Steuernummern der Verkäufer werden nie gespeichert.',
        { sub: '6.2 Berichtigung und Wiederherstellung' },
        'Alle Einträge lassen sich direkt bearbeiten; versehentlich gelöschte Stände können aus der lokalen Backup-Historie oder dem Cloud-Backup wiederhergestellt werden.',
        { sub: '6.3 Alle lokalen und Cloud-Daten löschen' },
        {
          list: [
            '(Empfohlen) Exportieren Sie zuerst eine JSON-Sicherung.',
            'Melden Sie sich bei Google an, wenn auch die Cloud-Dateien gelöscht werden sollen.',
            'Wählen Sie „Einstellungen → Alle Daten löschen“ und bestätigen Sie.',
            'Der Dienst löscht alle ACACIA-Dateien im appDataFolder (acacia_data_v2.json, acacia_backup_v2.json, acacia_spaces_v1.json und acacia_data.json), widerruft den Zugriff und entfernt sämtliche lokalen Daten, Backups, Einstellungen und Caches.',
          ],
        },
        'Alternativ können Sie den Zugriff jederzeit in Google Drive unter „Apps verwalten“ oder in Ihrem Google-Konto (https://myaccount.google.com/connections) entfernen.',
        { sub: '6.4 Widerruf der Einwilligung' },
        'Sie können sich jederzeit von Google abmelden, unter „Einstellungen → Cloud-Synchronisierung“ nur die Cloud-Kopie löschen (während lokale Daten erhalten bleiben) oder Standort- und Mitteilungsberechtigungen deaktivieren.',
      ],
    },
    {
      id: 'children',
      heading: '7. Datenschutz für Kinder',
      blocks: ['Der Dienst richtet sich nicht an Kinder unter 13 Jahren, und wir erfassen wissentlich keine Daten von Kindern. Minderjährige sollten den Dienst nur mit Zustimmung ihrer Erziehungsberechtigten nutzen.', 'Das Alter des Babys ist eine freiwillige Funktion für Eltern und Betreuungspersonen: Der eingegebene Spitzname und Geburtstag bleiben mit Ihren übrigen Daten auf Ihrem Gerät (bei aktivierter Synchronisierung auch in Ihrem eigenen Google Drive). Wir erhalten sie nicht, und Sie können sie jederzeit in den Einstellungen löschen.'],
    },
    {
      id: 'changes',
      heading: '8. Änderungen dieser Erklärung',
      blocks: ['Bei Funktions- oder Gesetzesänderungen aktualisieren wir diese Erklärung sowie das Datum „Zuletzt aktualisiert“ und weisen auf wesentliche Änderungen in der App hin.'],
    },
    {
      id: 'contact',
      heading: '9. Kontakt',
      blocks: ['Bei Fragen oder Anliegen zu dieser Datenschutzerklärung oder Ihren Daten erreichen Sie uns unter {email}.'],
    },
  ],
}
