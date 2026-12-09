import { Shelter } from "@/ui/shelter";
import { View, type SearchParams } from "../view";

export const dynamic = "force-dynamic";

export default async function Page(props: { searchParams: SearchParams }) {
  const selected = (await props.searchParams).h;
  return (
    <View searchParams={props.searchParams}>
      <Shelter selected={typeof selected === "string" ? selected : undefined} />
    </View>
  );
}
