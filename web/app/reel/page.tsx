import { Reel } from "@/components/reel/Reel";
import { reelMetadata } from "./shared";

export const metadata = reelMetadata(0);

export default function ReelPage() {
  return <Reel start={0} />;
}
