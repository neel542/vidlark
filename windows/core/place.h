#pragma once
// Where sound goes in a file that runs from the take's start without holes. Plain arithmetic with no
// Windows in it, so the tests check it on any computer; capture/writer.cpp does the writing.

namespace vl {

// What to do with one packet of sound: silence first, then the packet without its first `skip` samples.
struct SoundPlace {
    long long silence = 0;  // samples of silence to write before the packet
    unsigned skip = 0;      // samples at the packet's start to leave out
    unsigned count = 0;     // samples of the packet to write after those
};

// The file holds `written` samples so far. The packet's first sample belongs at sample `at`, counted from
// the take's start on the PC's clock, and the packet holds `frames` samples at `rate` a second.
//   - Sound from before the take's start is left out.
//   - Sound within 10 ms of its place follows straight on from the last packet.
//   - A gap of more than 10 ms is filled with silence.
//   - An overlap of more than 10 ms is left out. Without this, sound that got ahead of the clock (a mic
//     whose own clock runs a little fast, one late time on a packet) stayed ahead for the rest of the
//     take, and the sound drifted behind the picture.
inline SoundPlace soundPlace(long long written, long long at, unsigned frames, unsigned rate) {
    SoundPlace place;
    const long long slack = rate / 100;
    long long from = 0;  // the first sample of the packet that is kept
    if (at < 0) from = -at;
    const long long first = at + from;  // where that sample belongs
    if (first > written + slack) {
        place.silence = first - written;
    } else if (first < written - slack) {
        from += written - first;
    }
    if (from >= static_cast<long long>(frames)) return SoundPlace{};  // nothing of it is kept, so no silence either
    place.skip = static_cast<unsigned>(from);
    place.count = frames - place.skip;
    return place;
}

// Where a file written this way begins, in seconds from the take's start, when its first packet belonged
// at sample `at`: the take's start, because the wait for the first sound is silence in the file. Only a
// first packet inside the 10 ms that is not filled moves it, by that much. This is "at" in "mic-start".
inline double placedStart(long long at, unsigned rate) {
    return at > 0 && at <= static_cast<long long>(rate / 100) ? static_cast<double>(at) / rate : 0.0;
}

}  // namespace vl
