import math
from openlr import binary_decode # okay, so openlr is from tomtom https://github.com/tomtom-international/openlr to bette rmatch locations between the chicago historical dataset and tomtom's


EARTH_RADIUS = 6371000
DIRECTIONS = {"NB": 0,"EB": 90,"SB": 180,"WB": 270} # cardinal directions for each bound

def project(point, origin):
    lon,lat = point
    origin_lon,origin_lat = origin
    return (EARTH_RADIUS*math.radians(lon-origin_lon)*math.cos(math.radians(origin_lat)), EARTH_RADIUS*math.radians(lat-origin_lat))


def bearing(start, end):
    return math.degrees(math.atan2(end[0]-start[0], end[1]-start[1]))%360


def angle_difference(first, second):
    return abs((first-second + 180) %360 - 180)


def position_on_road(point, road): # return the distance to the line AND distance along the line
    best = (float("inf"), 0)
    travelled = 0
    for start, end in zip(road, road[1:]):
        dx,dy = end[0]-start[0], end[1]-start[1]
        length = math.hypot(dx, dy)
        
        if length == 0:
            continue

        fraction = max(0, min(1, ((point[0]-start[0]) * dx + (point[1]-start[1]) * dy)/(length**2)))
        closest = (start[0]+fraction * dx, start[1]+fraction * dy)
        distance = math.dist(point,closest)

        if distance < best[0]:
            best = (distance, travelled+fraction*length)
        travelled +=length
    return best


def point_along(road, distance):
    for start, end in zip(road, road[1:]):
        length = math.dist(start, end)
        if length == 0:
            continue
        if distance <= length:
            fraction = distance / length
            return (start[0] + fraction * (end[0] - start[0]), start[1] + fraction * (end[1] - start[1]))
        distance -= length
    return road[-1]


def candidate_matches(document, segments, max_distance=25, max_request_distance=25):
    result = {
        "segmentID": None,
        "candidateSegmentIDs": [],
        "segmentMatchCandidates": [],
        "matchStatus": "unresolved",
        "matchMethod": "openlr_geometry_v1",
    }

    code = document.get("openlr")
    if not code: # default check
        result["matchReason"] = "missing_openlr"
        return result

    try:
        reference = binary_decode(code)
    except Exception:
        result["matchReason"] = "invalid_openlr"
        return result

    points = getattr(reference, "points", ())
    if len(points) != 2:
        result["matchReason"] = "unsupported_reference"
        return result

    if reference.poffs != 0 or reference.noffs != 0:
        result["matchReason"] = "unsupported_offsets"
        return result

    geometry = document.get("roadGeometry", {}).get("coordinates", [])
    if len(geometry) < 2:
        result["matchReason"] = "missing_geometry"
        return result

    origin = geometry[0]
    road = [project(point, origin) for point in geometry]
    length = sum(math.dist(a,b) for a,b in zip(road,road[1:]))
    if length < 40:
        result["matchReason"] ="short_geometry"
        return result

    first_bearing = bearing(road[0], point_along(road, 20))
    reversed_road = road[::-1]
    last_bearing = bearing(reversed_road[0], point_along(reversed_road,20))

    if ((angle_difference(first_bearing, points[0].bear) > 45) or (angle_difference(last_bearing, points[-1].bear) > 45)):
        result["matchReason"] = "geometry_direction_unresolved"
        return result

    # optimization step by using a bounded box. Throwback to 225
    requestedPoint = None
    minX = min(point[0] for point in road)-max_distance
    maxX = max(point[0] for point in road)+max_distance
    minY = min(point[1] for point in road)-max_distance
    maxY = max(point[1] for point in road)+max_distance
    

    for segment in segments:
        direction = DIRECTIONS.get(segment.get("direction"))
        if direction is None:
            continue
        try:
            start = project(segment["startCoordinates"]["coordinates"], origin)
            end = project(segment["endCoordinates"]["coordinates"], origin)
            midpoint = project(segment["coordinates"]["coordinates"], origin)
        except (KeyError, TypeError, ValueError, IndexError):
            continue

        # Reject segments outside the TomTom road bounding box
        if not all((minX<=point[0]<=maxX) and (minY <= point[1] <= maxY) for point in (start, end, midpoint)):
            continue

        if math.dist(start, end) <20:
            continue
        if angle_difference(bearing(start,end), direction) > 45:
            continue



        start_position = position_on_road(start, road)
        end_position = position_on_road(end, road)

        if (end_position[1]-start_position[1]) < 20:
            continue

        samples = [(start[0] + fraction * (end[0] - start[0]), start[1] + fraction * (end[1] - start[1])) for fraction in (0,0.25,0.5,0.75,1)]
        samples.append(midpoint)

        maximum_distance = max(position_on_road(point, road)[0] for point in samples)
        if maximum_distance > max_distance:
            continue

        if requestedPoint is None:
            requestedPoint =project(document["coordinates"]["coordinates"],origin)
        
        request_distance,_=position_on_road(requestedPoint,[start,end])
        if request_distance>max_request_distance:
            continue

        result["segmentMatchCandidates"].append({
            "distanceFromRequestMeters": round(request_distance, 2),
            "segmentID": segment["segmentID"],
            "roadname": segment.get("roadname"),
            "direction": segment.get("direction"),
            "fromSegment": segment.get("fromSegment"),
            "toSegment": segment.get("toSegment"),
            "relation": "approximate_overlap",
            "maxDistanceMeters": round(maximum_distance, 2),
        })

    candidates = result["segmentMatchCandidates"]
    candidates.sort(key=lambda item: item["segmentID"])
    result["candidateSegmentIDs"] = [item["segmentID"] for item in candidates]
    result["matchStatus"] = ("candidate_overlap" if candidates else "unresolved")
    result["matchReason"] = ("requires_review" if candidates else "no_candidate")



    return result
