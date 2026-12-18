// Tests for the library's folder naming and the events.jsonl log.
#include "check.h"
#include "events.h"
#include "library.h"

#include <fstream>
#include <random>
#include <thread>

namespace {
fs::path tempDir(const char* name) {
    fs::path dir = fs::temp_directory_path() / (std::string(name) + "-" + std::to_string(std::random_device{}()));
    fs::create_directories(dir);
    return dir;
}
}  // namespace

TEST("safeName swaps the characters folders cannot have, trims, and keeps 60 letters") {
    CHECK(vl::safeName("Fix a listing: part 1/2") == "Fix a listing- part 1-2");
    CHECK(vl::safeName("   ") == "Untitled");
    CHECK(vl::safeName("  Brand Registry \n") == "Brand Registry");
    std::string long70(70, 'a');
    CHECK(vl::safeName(long70).size() == 60);
    std::string accents;
    for (int i = 0; i < 70; i++) accents += "\xC3\xA9";  // e with an accent, two bytes each
    CHECK(vl::safeName(accents).size() == 120);
}

TEST("newRecordingFolder makes <date> <title>/recording-N and counts on") {
    fs::path root = tempDir("vidlark-library");
    std::optional<fs::path> video;
    fs::path first = vl::newRecordingFolder(root, video, std::string("Fix a listing"));
    CHECK(video.has_value());
    CHECK(vl::utf8(first.filename()) == "recording-1");
    CHECK(vl::utf8(first.parent_path().filename()) == vl::today() + " Fix a listing");
    fs::path second = vl::newRecordingFolder(root, video, std::string("Fix a listing"));
    CHECK(vl::utf8(second.filename()) == "recording-2");
    std::optional<fs::path> other;
    fs::path third = vl::newRecordingFolder(root, other, std::string("Fix a listing"));
    CHECK(vl::utf8(third.parent_path().filename()) == vl::today() + " Fix a listing (2)");
    std::optional<fs::path> quick;
    fs::path fourth = vl::newRecordingFolder(root, quick, std::nullopt);
    CHECK(vl::utf8(fourth.parent_path().filename()).find("Quick recording ") != std::string::npos);
    fs::remove_all(root);
}

TEST("takes with the same title share a video folder, as recording-1, recording-2 and on") {
    fs::path root = tempDir("vidlark-takes");
    vl::VideoFolders videos;
    fs::path first = vl::newRecordingFolder(root, videos, std::string("Fix a listing"));
    fs::path second = vl::newRecordingFolder(root, videos, std::string("Fix a listing"));
    CHECK(vl::utf8(first.filename()) == "recording-1");
    CHECK(vl::utf8(second.filename()) == "recording-2");
    CHECK(second.parent_path() == first.parent_path());
    // Another title is another video, and coming back to the first title goes back to its folder.
    fs::path other = vl::newRecordingFolder(root, videos, std::string("Brand Registry"));
    CHECK(vl::utf8(other.filename()) == "recording-1");
    CHECK(other.parent_path() != first.parent_path());
    fs::path third = vl::newRecordingFolder(root, videos, std::string("Fix a listing"));
    CHECK(vl::utf8(third.filename()) == "recording-3");
    CHECK(third.parent_path() == first.parent_path());
    // With no title, every take is a video of its own.
    fs::path quick = vl::newRecordingFolder(root, videos, std::nullopt);
    fs::path quickAgain = vl::newRecordingFolder(root, videos, std::nullopt);
    CHECK(vl::utf8(quick.filename()) == "recording-1");
    CHECK(vl::utf8(quickAgain.filename()) == "recording-1");
    CHECK(quick.parent_path() != quickAgain.parent_path());
    // A video folder deleted between takes is made again.
    fs::remove_all(first.parent_path());
    fs::path fresh = vl::newRecordingFolder(root, videos, std::string("Fix a listing"));
    CHECK(vl::utf8(fresh.filename()) == "recording-1");
    CHECK(fs::is_directory(fresh));
    fs::remove_all(root);
}

TEST("a video folder swapped for a link to somewhere else is not written into") {
    fs::path root = tempDir("vidlark-takes-link"), elsewhere = tempDir("vidlark-elsewhere");
    vl::VideoFolders videos;
    fs::path first = vl::newRecordingFolder(root, videos, std::string("Fix a listing"));
    const fs::path video = first.parent_path();
    fs::remove_all(video);
    std::error_code ec;
    fs::create_directory_symlink(elsewhere, video, ec);
    // Making a link needs a right some Windows accounts do not have: nothing to check without one.
    if (!ec) {
        fs::path next = vl::newRecordingFolder(root, videos, std::string("Fix a listing"));
        CHECK(fs::is_empty(elsewhere));
        CHECK(fs::canonical(next.parent_path().parent_path()) == fs::canonical(root));
        CHECK(vl::utf8(next.filename()) == "recording-1");
        // The new folder is the video's folder from here on.
        fs::path after = vl::newRecordingFolder(root, videos, std::string("Fix a listing"));
        CHECK(after.parent_path() == next.parent_path());
        CHECK(vl::utf8(after.filename()) == "recording-2");
    }
    fs::remove_all(root);
    fs::remove_all(elsewhere);
}

TEST("folderInside passes only folders at or under the root") {
    fs::path base = tempDir("vidlark-inside");
    fs::path root = base / "Vidlark Recordings";
    fs::path take = root / "2026-12-18 Fix a listing" / "recording-1";
    fs::path beside = base / "Vidlark Recordings 2";  // begins with the same letters, but is not inside
    fs::create_directories(take);
    fs::create_directories(beside);
    { std::ofstream(take / "camera.mov") << "x"; }
    CHECK(vl::folderInside(root, take).has_value());
    CHECK(vl::folderInside(root, root).has_value());
    CHECK(vl::folderInside(root, take / ".." / "recording-1").has_value());  // ".." that stays inside
    CHECK(!vl::folderInside(root, beside));
    CHECK(!vl::folderInside(root, base));
    CHECK(!vl::folderInside(root, take / ".." / ".." / ".." / "Vidlark Recordings 2"));  // ".." that leaves
    CHECK(!vl::folderInside(root, take / "camera.mov"));  // a file, not a folder
    CHECK(!vl::folderInside(root, root / "missing"));
    CHECK(!vl::folderInside(root, fs::path()));
    CHECK(!vl::folderInside(base / "missing", take));
    // A link inside the root that leads out of it (where this computer lets a test make one).
    std::error_code noLink;
    fs::create_directory_symlink(beside, root / "link", noLink);
    if (!noLink) CHECK(!vl::folderInside(root, root / "link"));
    fs::remove_all(base);
}

TEST("EventLog writes lines readEvents reads back") {
    fs::path dir = tempDir("vidlark-events");
    fs::path file = dir / "events.jsonl";
    auto t0 = vl::EventLog::Clock::now();
    {
        vl::EventLog log(file, t0);
        log.write({{"type", "start"}, {"wall", vl::wallClock()}, {"title", "Fix a listing"}, {"screen", ""},
                   {"extraMics", {{{"file", "mic-2.m4a"}, {"name", "Yeti"}}}}, {"videoMic", "mic-2.m4a"}}, t0);
        log.write({{"type", "mic-start"}, {"file", "mic-2.m4a"}, {"at", 0.042}}, t0 + std::chrono::milliseconds(42));
        log.write({{"type", "card"}, {"index", 1}, {"section", "Hook"}}, t0 + std::chrono::milliseconds(1500));
        log.write({{"type", "stop"}}, t0 + std::chrono::milliseconds(12345));
    }
    auto events = vl::readEvents(file);
    CHECK(events.has_value());
    if (events) {
        CHECK(events->title == std::optional<std::string>("Fix a listing"));
        CHECK(events->cameraFirst);
        CHECK(events->videoMic == std::optional<std::string>("mic-2.m4a"));
        CHECK(events->micNames.at("mic-2.m4a") == "Yeti");
        CHECK_NEAR(events->micStarts.at("mic-2.m4a"), 0.042, 1e-9);
        CHECK(events->cards.size() == 1);
        CHECK_NEAR(events->stopTime.value_or(0), 12.345, 1e-9);
        CHECK(events->skippedLines == 0);
    }
    std::string text = vl::readFile(file);
    CHECK(text.find("\"t\":12.345") != std::string::npos);
    CHECK(text.find("{\"index\":1,\"section\":\"Hook\",\"t\":1.5,\"type\":\"card\"}") != std::string::npos);
    fs::remove_all(dir);
}
