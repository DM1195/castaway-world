import { ImageResponse } from "next/og";

// The home-screen icon on an iPhone: the flying star on navy, as a 180 px PNG.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#1A2741" }}>
        <svg width="140" height="140" viewBox="86 86 340 340">
          <polygon fill="#D3943B" points="256,86 290,190 400,190 311,254 345,358 256,294 167,358 201,254 112,190 222,190" />
        </svg>
      </div>
    ),
    size,
  );
}
