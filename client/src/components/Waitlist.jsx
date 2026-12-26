
import React from "react";

const Waitlist = () => {
  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#FAF6F2",
        color: "#6B0F2D",
        fontFamily: "Georgia, serif",
        padding: "50px 20px",
        boxSizing: "border-box",
      }}
    >
      <main
        style={{
          maxWidth: "850px",
          margin: "0 auto",
          textAlign: "center",
        }}
      >
        <p
          style={{
            letterSpacing: "5px",
            fontSize: "15px",
            fontWeight: "bold",
            marginBottom: "55px",
          }}
        >
          G I F T L O O M
        </p>

        <p
          style={{
            color: "#8F6B7B",
            letterSpacing: "3px",
            fontSize: "12px",
            textTransform: "uppercase",
          }}
        >
          Something thoughtful is coming
        </p>

        <h1
          style={{
            fontSize: "clamp(38px, 7vw, 65px)",
            fontWeight: "normal",
            lineHeight: "1.15",
            margin: "20px 0",
          }}
        >
          Make Every Gift
          <br />
          <span style={{ color: "#B77B91", fontStyle: "italic" }}>
            Feel Special.
          </span>
        </h1>

        <p
          style={{
            maxWidth: "570px",
            margin: "0 auto 35px",
            color: "#8F6B7B",
            fontFamily: "Arial, sans-serif",
            fontSize: "16px",
            lineHeight: "1.8",
          }}
        >
          Discover a more thoughtful way to celebrate the people you love.
          GiftLoom is bringing meaningful gifting, personal touches, and
          unforgettable surprises together in one place.
        </p>

        <a
          href="https://docs.google.com/forms/d/e/1FAIpQLScREKe0ZM4GdD0s5hXkLI6IDpIY_hUXJxAptsg55b_-uODNlg/viewform?usp=publish-editor"
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-block",
            backgroundColor: "#6B0F2D",
            color: "#FFFFFF",
            padding: "16px 35px",
            textDecoration: "none",
            letterSpacing: "1px",
            fontFamily: "Arial, sans-serif",
            fontSize: "13px",
            borderRadius: "3px",
            marginBottom: "35px",
          }}
        >
          JOIN THE WAITLIST
        </a>

        <div
          style={{
            backgroundColor: "#FFFFFF",
            border: "1px solid #E7B6C1",
            borderRadius: "8px",
            padding: "15px",
            margin: "10px auto",
            maxWidth: "650px",
          }}
        >
          <iframe
            title="GiftLoom Early Access Waitlist"
            src="https://docs.google.com/forms/d/e/1FAIpQLScREKe0ZM4GdD0s5hXkLI6IDpIY_hUXJxAptsg55b_-uODNlg/viewform?embedded=true"
            width="100%"
            height="550"
            frameBorder="0"
            marginHeight="0"
            marginWidth="0"
            style={{ border: "none" }}
          >
            Loading…
          </iframe>
        </div>

        <p
          style={{
            color: "#8F6B7B",
            fontFamily: "Arial, sans-serif",
            fontSize: "12px",
            marginTop: "35px",
          }}
        >
          Thoughtful gifting starts here. © GiftLoom
        </p>
      </main>
    </div>
  );
};

export default Waitlist;
