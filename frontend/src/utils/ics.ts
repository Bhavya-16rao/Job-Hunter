export function downloadIcsEvent(opts: {
  title: string;
  description: string;
  dateIso: string;
  location?: string;
  fileName?: string;
}) {
  const dt = new Date(opts.dateIso);
  if (Number.isNaN(dt.getTime())) return;

  const formatUtc = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const start = new Date(dt.getTime());
  start.setHours(9, 0, 0, 0);
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  const escapeText = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Job Hunter//Career Calendar//EN',
    'BEGIN:VEVENT',
    `UID:jh-${Date.now()}@jobhunter.app`,
    `DTSTAMP:${formatUtc(new Date())}`,
    `DTSTART:${formatUtc(start)}`,
    `DTEND:${formatUtc(end)}`,
    `SUMMARY:${escapeText(opts.title)}`,
    `DESCRIPTION:${escapeText(opts.description)}`,
    opts.location ? `LOCATION:${escapeText(opts.location)}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .filter(Boolean)
    .join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = opts.fileName || 'job-hunter-event.ics';
  a.click();
  URL.revokeObjectURL(url);
}
