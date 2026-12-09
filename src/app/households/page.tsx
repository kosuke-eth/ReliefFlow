import { Households } from "@/ui/households";
import { View, type SearchParams } from "../view";

export const dynamic = "force-dynamic";

export default async function Page(props: { searchParams: SearchParams }) {
  const selected = (await props.searchParams).h;
  return (
    <View searchParams={props.searchParams}>
      <Households selected={typeof selected === "string" ? selected : undefined} />
    </View>
  );
}
