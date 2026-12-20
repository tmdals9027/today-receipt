import { defineConfig } from "@apps-in-toss/web-framework/config";

export default defineConfig({
  // 콘솔에 등록한 appName과 동일해야 getTossShareLink 딥링크가 정상 동작해요.
  appName: "today-receipt",

  // TODO: saveBase64Data(영수증 이미지 저장), fetchContacts(찐친 초대 실연동 시) 등에
  // 필요한 권한이 있다면 개발자센터 문서에서 정확한 permission 값을 확인해 추가해주세요.
  permissions: [],

  webBundleDir: "dist"
});
