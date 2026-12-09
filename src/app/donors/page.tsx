import { Donors } from "@/ui/donors";
import { View, type SearchParams } from "../view";

export const dynamic = "force-dynamic";

export default function Page(props: { searchParams: SearchParams }) {
  return (
    <View searchParams={props.searchParams}>
      <Donors />
    </View>
  );
}
