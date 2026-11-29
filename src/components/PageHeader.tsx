export default function PageHeader({
  title,
  middle,
  action,
}: {
  title: string;
  middle?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-border pb-6 sm:mb-10">
      <h1 className="min-w-0 font-serif text-3xl break-words text-foreground sm:shrink-0 sm:text-4xl">{title}</h1>
      {/* On phones the search/filter row drops below the title + action. */}
      {middle && <div className="order-last w-full sm:order-none sm:w-auto sm:flex-1">{middle}</div>}
      {action && <div className="ml-auto shrink-0">{action}</div>}
    </div>
  );
}
