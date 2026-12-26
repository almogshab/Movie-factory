import { EnginePicker } from "@/components/EnginePicker";
import example from "@/lib/schema/example-project.json";
import { AspectRatioSchema, getDimensions, VideoProjectConfigSchema } from "@/lib/schema/project";

export default function Home() {
  // Fails the build if the example file drifts from the schema.
  const project = VideoProjectConfigSchema.parse(example);

  return (
    <main className="mx-auto max-w-3xl space-y-12 px-6 py-16">
      <header className="border-b-4 border-[#fca311] pb-6">
        <h1 className="text-5xl font-black">מפעל הסרטונים</h1>
        <p className="mt-3 text-lg text-white/80">שלד הפרויקט פועל. הרינדור עצמו עדיין לא מומש.</p>
      </header>

      <EnginePicker initial={project.engine} />

      <section>
        <h2 className="mb-4 text-lg font-bold">פורמטים נתמכים</h2>
        <ul className="flex flex-wrap items-end gap-8">
          {AspectRatioSchema.options.map((ratio) => {
            const { width, height } = getDimensions(ratio);
            return (
              <li key={ratio} className="text-center">
                <div
                  className="mx-auto border-2 border-white"
                  style={{ width: width / 12, height: height / 12 }}
                />
                <p className="mt-2" dir="ltr">
                  {ratio} ({width}×{height})
                </p>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="text-white/80">
        קובץ הדוגמה תקין: {project.title}, {project.scenes.length} סצנות, {project.durationInSeconds} שניות.
      </p>
    </main>
  );
}
