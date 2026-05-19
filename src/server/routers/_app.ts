// Root tRPC router. Add new feature routers here.
import { router } from "../trpc";
import { institutionRouter } from "./institution";
import { branchRouter } from "./branch";
import { teamRouter } from "./team";
import { profileRouter } from "./profile";
import { billingRouter } from "./billing";
import { subscriptionRouter } from "./subscription";
import { onboardingRouter } from "./onboarding";
import { adminRouter } from "./admin";
import { authRouter } from "./auth";
import { branchAuthRouter } from "./branchAuth";
import { classRouter } from "./class";
import { sectionRouter } from "./section";
import { studentRouter } from "./student";
import { guardianRouter } from "./guardian";
import { staffRouter } from "./staff";
import { admissionRouter } from "./admission";
import { documentRouter } from "./document";
import { feeCategoryRouter } from "./feeCategory";
import { feeStructureRouter } from "./feeStructure";
import { feeConcessionRouter } from "./feeConcession";
import { voucherRouter } from "./voucher";
import { paymentRouter } from "./payment";
import { feeReportsRouter } from "./feeReports";
import { feeTemplateRouter } from "./feeTemplate";
import { ownerRouter } from "./owner";
import { announcementRouter } from "./announcement";
import { auditRouter } from "./audit";
import { attendanceRouter } from "./attendance";
import { subjectRouter } from "./subject";
import { academicTermRouter } from "./academicTerm";
import { examRouter } from "./exam";
import { classTestRouter } from "./classTest";
import { marksRouter } from "./marks";
import { messageTemplateRouter } from "./messageTemplate";
import { communicationRouter } from "./communication";
import { notificationSettingsRouter } from "./notificationSettings";
import { feedbackRouter } from "./feedback";
import { expenseRouter } from "./expense";
import { salaryRouter } from "./salary";

export const appRouter = router({
  auth: authRouter,
  branchAuth: branchAuthRouter,
  institution: institutionRouter,
  branch: branchRouter,
  team: teamRouter,
  profile: profileRouter,
  billing: billingRouter,
  subscription: subscriptionRouter,
  onboarding: onboardingRouter,
  admin: adminRouter,
  class: classRouter,
  section: sectionRouter,
  student: studentRouter, // hosts list / create / update / softDelete / restore / bulkImport / …
  guardian: guardianRouter,
  staff: staffRouter,
  admission: admissionRouter,
  document: documentRouter,
  feeCategory: feeCategoryRouter,
  feeStructure: feeStructureRouter,
  feeConcession: feeConcessionRouter,
  voucher: voucherRouter,
  payment: paymentRouter,
  feeReports: feeReportsRouter,
  feeTemplate: feeTemplateRouter,
  owner: ownerRouter,
  announcement: announcementRouter,
  audit: auditRouter,
  attendance: attendanceRouter,
  subject: subjectRouter,
  academicTerm: academicTermRouter,
  exam: examRouter,
  classTest: classTestRouter,
  marks: marksRouter,
  messageTemplate: messageTemplateRouter,
  communication: communicationRouter,
  notificationSettings: notificationSettingsRouter,
  feedback: feedbackRouter,
  expense: expenseRouter,
  salary: salaryRouter,
});

export type AppRouter = typeof appRouter;
