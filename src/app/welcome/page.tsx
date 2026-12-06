import { requireViewer } from "@/lib/session";
import { safeNext } from "@/lib/auth/domain";
import { PageTitle } from "@/components/page-title";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Complete your profile" };

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { profile } = await requireViewer();
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Complete your profile">
        One time only. This helps owners find the problem and lets us count turnout by batch.
      </PageTitle>
      <ProfileForm profile={profile} next={safeNext(next)} />
    </div>
  );
}
