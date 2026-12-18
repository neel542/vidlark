// Tests for where sound goes in a file (core/place.h): the rules capture::placeSound writes by, for the
// main mic in camera.mov and screen.mov, each extra mic's file, and the computer's sound.
#include "check.h"
#include "place.h"

#include <algorithm>
#include <cstdlib>

namespace {

constexpr unsigned rate = 48000;
constexpr unsigned packet = 480;  // 10 ms, what Windows hands over at a time

// A sound track as capture::placeSound fills it: how long it is, and how far the sound in it is from
// its place on the clock.
struct Track {
    long long written = 0;
    long long silence = 0;
    long long leftOut = 0;
    long long worst = 0;  // the furthest any kept sound landed from its place, in samples

    void add(long long at, unsigned frames = packet) {
        const vl::SoundPlace place = vl::soundPlace(written, at, frames, rate);
        written += place.silence;
        silence += place.silence;
        leftOut += frames - place.count;
        if (place.count > 0) worst = std::max(worst, std::llabs(written - (at + place.skip)));
        written += place.count;
    }
};

}  // namespace

TEST("sound in step with the clock follows straight on") {
    Track track;
    for (int i = 0; i < 1000; i++) track.add(static_cast<long long>(i) * packet);
    CHECK(track.written == 1000LL * packet);
    CHECK(track.silence == 0);
    CHECK(track.leftOut == 0);
    CHECK(track.worst == 0);
}

TEST("sound from before the take's start is left out") {
    vl::SoundPlace place = vl::soundPlace(0, -200, packet, rate);
    CHECK(place.silence == 0);
    CHECK(place.skip == 200);
    CHECK(place.count == 280);
    place = vl::soundPlace(0, -480, packet, rate);
    CHECK(place.count == 0);
    place = vl::soundPlace(0, -5000, packet, rate);
    CHECK(place.count == 0);
    CHECK(place.silence == 0);
}

TEST("a gap of more than 10 ms is filled with silence, a smaller one is not") {
    vl::SoundPlace place = vl::soundPlace(48000, 48000 + 480, packet, rate);
    CHECK(place.silence == 0);
    CHECK(place.skip == 0);
    CHECK(place.count == packet);
    place = vl::soundPlace(48000, 48000 + 481, packet, rate);
    CHECK(place.silence == 481);
    CHECK(place.skip == 0);
    CHECK(place.count == packet);
}

TEST("sound more than 10 ms ahead of its place is left out, less is kept") {
    // The file is 10 ms ahead of this packet: near enough, it follows on.
    vl::SoundPlace place = vl::soundPlace(48000, 48000 - 480, packet, rate);
    CHECK(place.silence == 0);
    CHECK(place.skip == 0);
    CHECK(place.count == packet);
    // A sample more: the part already covered goes, and the rest lands in its place.
    place = vl::soundPlace(48000, 48000 - 481, 960, rate);
    CHECK(place.silence == 0);
    CHECK(place.skip == 481);
    CHECK(place.count == 479);
    // All of it is covered already.
    place = vl::soundPlace(48000, 40000, packet, rate);
    CHECK(place.count == 0);
    CHECK(place.silence == 0);
}

// The drift the audit found: nothing took sound out again once the file had got ahead of the clock, so
// from then on every sound was late by that much.
TEST("silence written ahead of the clock does not push the sound after it late") {
    Track track;
    track.written = 2 * rate;  // silence up to 2 s, as for the computer's sound while nothing plays
    for (int i = 0; i < 150; i++) track.add(rate * 3 / 2 + static_cast<long long>(i) * packet);  // sound timed from 1.5 s
    CHECK(track.worst <= rate / 100);
    CHECK(std::llabs(track.written - (rate * 3 / 2 + 150LL * packet)) <= rate / 100);
}

TEST("a mic whose own clock runs fast or slow stays within 10 ms of the PC's clock for an hour") {
    for (double speed : {1.0001, 0.9999}) {  // a ten thousandth off, which over an hour is a third of a second
        Track track;
        const long long packets = 3600LL * rate / packet;
        for (long long i = 0; i < packets; i++) track.add(static_cast<long long>(i * packet / speed));
        CHECK(track.worst <= rate / 100);
        CHECK(std::llabs(track.written - static_cast<long long>(packets * packet / speed)) <= rate / 100 + packet);
        // The fast mic had sound left out and the slow one silence put in, a third of a second of it.
        CHECK(std::llabs(track.leftOut + track.silence - 17280) <= 2 * packet);
    }
}

// The audit's other finding: "mic-start" said an extra mic's file began when its first sound came, though
// the wait before it is silence in the file, so a mic lined up by the clock was late by that wait.
TEST("a mic that starts late has its sound at its place, so its file begins at the take's start") {
    for (long long at : {-1440LL, -200LL, 0LL, 1LL, 240LL, 480LL, 481LL, 12000LL, 96000LL}) {
        const vl::SoundPlace place = vl::soundPlace(0, at, packet, rate);
        if (place.count == 0) {
            CHECK(at + packet <= 0);  // only sound from wholly before the start is not kept
            continue;
        }
        const long long inFile = place.silence;      // where the first sound kept sits in the file
        const long long inTake = at + place.skip;    // where it belongs in the take
        // Where the file begins in the take, plus the place in the file, is the place in the take.
        CHECK_NEAR(vl::placedStart(at, rate) * rate + inFile, inTake, 0.5);
    }
    // A first sound a quarter of a second in: a quarter of a second of silence, then the sound, in a file
    // that begins at 0 and not at 0.25.
    CHECK(vl::soundPlace(0, 12000, packet, rate).silence == 12000);
    CHECK(vl::placedStart(12000, rate) == 0.0);
}
