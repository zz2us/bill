# 경비청구 영수증 정리기

모바일 카드 영수증 이미지를 올리고 메모만 작성하면, 경비청구 엑셀 양식(`.xls` / `.xlsx`)으로 자동 정리해 주는 정적 웹앱입니다.  
모든 영수증 OCR 인식은 **사용자 브라우저 내부(`Tesseract.js`)**에서만 처리되며, API 키나 별도 서버 없이 GitHub Pages에서 무료로 바로 동작합니다.

## 주요 기능

- **영수증 자동 인식 (무료 브라우저 OCR)**: 신한·KB·삼성·현대 등 모바일 카드 영수증에서 `사용일시(초단위)`, `업체명`, `사업자등록번호`, `금액`, `부가세` 자동 추출
- **메모 작성 & 자주 쓰는 메모 프리셋**: 사진 업로드 전·후로 메모를 간편하게 입력 및 수정 (`Ctrl+V` 스크린샷 붙여넣기 지원)
- **원본 경비청구 엑셀 양식 100% 호환**:
  - 시트명: `Worksheet`
  - 열 구성: `사용일시(초단위)`, `사용자`, `업체명`, `사업자등록번호`, `금액`, `부가세`, `분류`, `증빙구분`, `지급상태`, `중복`, `메모`
  - 사용일시 최신순 자동 정렬, 동일 업체+금액 자동 중복 감지
  - `.xls` (원본 동일 형식) 및 `.xlsx` 모두 다운로드 지원
- **기존 엑셀 불러오기(이어쓰기)** & **브라우저 자동 임시 저장**

## 로컬 실행

```bash
npm install
npm run dev
```

## GitHub Pages 배포 방법

`.github/workflows/deploy.yml`이 이미 포함되어 있어 아래 순서대로 올리면 자동 배포됩니다.

1. GitHub에 새 저장소(예: `expense-receipt-excel`)를 생성합니다.
2. 아래 명령어로 코드를 푸시합니다:
   ```bash
   git remote add origin https://github.com/<본인ID>/<저장소명>.git
   git push -u origin main
   ```
3. GitHub 저장소의 **Settings → Pages → Build and deployment → Source**를 **GitHub Actions**로 설정합니다.
4. 잠시 후 Actions 배포가 완료되면 `https://<본인ID>.github.io/<저장소명>/` 주소로 바로 접속할 수 있습니다.
