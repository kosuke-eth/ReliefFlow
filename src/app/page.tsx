import { Overview } from "@/ui/overview";
import { View, type SearchParams } from "./view";

export const dynamic = "force-dynamic";

export default function Page(props: { searchParams: SearchParams }) {
  return (
    <View searchParams={props.searchParams}>
      <Overview />
    </View>
  );
}
