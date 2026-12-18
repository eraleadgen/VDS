// Renders a chat bubble. Links the concierge sends (e.g. a partner page) are made tappable
// instead of sitting in the text as plain characters.
const URL_PATTERN = /(https?:\/\/[^\s)]+)/g;

export default function ChatMessage({ role, content, children }) {
  const isUser = role === 'user';
  const parts = String(content || '').split(URL_PATTERN);
  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] ${isUser ? 'bg-gold/15 border-gold/20' : 'bg-asphalt/60 border-vapor/10'} border rounded-lg px-3 py-2`}>
        <p className="text-sm text-vapor whitespace-pre-wrap leading-relaxed">
          {parts.map((part, i) => (
            /^https?:\/\//.test(part) ? (
              <a
                key={i}
                href={part}
                target="_blank"
                rel="noopener noreferrer"
                className="text-gold underline underline-offset-2 break-words"
              >
                {part}
              </a>
            ) : (
              part
            )
          ))}
        </p>
        {children}
      </div>
    </div>
  );
}